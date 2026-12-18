import { randomInt } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import {
  parseClientMessage,
  type ClientMessage,
  type DeviceId,
  type IceServer,
  type RejectReason,
  type ServerMessage,
} from '@remora/shared';
import type { Accounts, User } from './accounts.js';
import type { Devices } from './devices.js';
import type { SessionLog } from './session-log.js';
import { createIceServers, type TurnConfig } from './turn-credentials.js';

/** Connection attempts allowed per client and per minute (brute-force protection). */
const MAX_ATTEMPTS_PER_MINUTE = 5;
/** Largest WebSocket message accepted, in bytes. */
const MAX_PAYLOAD_BYTES = 128 * 1024;
/** Interval between two liveness checks of each connection. */
const HEARTBEAT_INTERVAL_MS = 30_000;

/** State the server keeps for each connected app. */
interface Client {
  socket: WebSocket;
  /** Public ID, set once the app has registered as a host. */
  hostId: DeviceId | null;
  /** The other side of the current session. */
  peer: Client | null;
  /** Host side: viewer waiting for an answer. */
  pendingViewer: Client | null;
  /** Viewer side: host that has been asked. */
  pendingHost: Client | null;
  /** Timestamps of recent connection and login attempts. */
  attempts: number[];
  /** Technician account this app is logged in with, if any. */
  user: User | null;
  /** Token of that login, deleted on logout. */
  token: string | null;
  /** Entry of the current session in the session log (on both peers). */
  sessionLogId: number | null;
  isAlive: boolean;
}

export interface SignalingServer {
  /** Port actually listened on (useful when started on port 0). */
  port: number;
  close(): Promise<void>;
}

export interface SignalingOptions {
  /** STUN/TURN settings. `null` (default): no relay, direct connections only. */
  turn?: TurnConfig | null;
  /**
   * Technician accounts. When given, only logged-in technicians can send connection requests.
   * `null` (default): no accounts, anyone can (tests).
   */
  accounts?: Accounts | null;
  /** Where sessions are recorded. `null` (default): not recorded. */
  sessionLog?: SessionLog | null;
  /** Permanent IDs. `null` (default): every connection gets a temporary ID. */
  devices?: Devices | null;
}

export function startSignalingServer(
  port: number,
  options: SignalingOptions = {},
): Promise<SignalingServer> {
  const turn = options.turn ?? null;
  const accounts = options.accounts ?? null;
  const sessionLog = options.sessionLog ?? null;
  const devices = options.devices ?? null;
  const wss = new WebSocketServer({ port, maxPayload: MAX_PAYLOAD_BYTES });
  const clients = new Map<WebSocket, Client>();
  const hosts = new Map<DeviceId, Client>();

  function send(client: Client | null, message: ServerMessage): void {
    if (client?.socket.readyState === WebSocket.OPEN) {
      client.socket.send(JSON.stringify(message));
    }
  }

  /** Fresh STUN/TURN credentials, only given to the two apps of a session being set up. */
  function iceServersField(): { iceServers?: IceServer[] } {
    return turn ? { iceServers: createIceServers(turn) } : {};
  }

  /** A technician only ever gets their own sessions; nothing without an account. */
  function sendHistory(client: Client): void {
    if (!client.user || !sessionLog) return;
    const entries = sessionLog
      .forUser(client.user.id)
      .map(({ id, hostId, hostName, label, startedAt, endedAt }) => ({
        id,
        hostId,
        hostName,
        label,
        startedAt,
        endedAt,
      }));
    send(client, { type: 'history', entries });
  }

  function reject(viewer: Client, reason: RejectReason): void {
    send(viewer, { type: 'rejected', reason });
  }

  function newHostId(): DeviceId {
    let id: DeviceId;
    do {
      id = String(randomInt(100_000_000, 1_000_000_000));
    } while (hosts.has(id) || devices?.isKnown(id));
    return id;
  }

  /**
   * The device's permanent ID when it sends its key, else a temporary one. If its ID is
   * already online (the same key used by two apps, e.g. a copied profile), the newcomer gets
   * a temporary ID: it never takes over the computer that is already connected.
   */
  function hostIdFor(deviceKey: string | undefined): DeviceId {
    if (deviceKey && devices) {
      const id = devices.idForKey(deviceKey, newHostId);
      if (!hosts.has(id)) return id;
    }
    return newHostId();
  }

  function isRateLimited(client: Client): boolean {
    const now = Date.now();
    client.attempts = client.attempts.filter((time) => now - time < 60_000);
    client.attempts.push(now);
    return client.attempts.length > MAX_ATTEMPTS_PER_MINUTE;
  }

  function endSession(client: Client): void {
    const peer = client.peer;
    if (!peer) return;
    if (client.sessionLogId !== null) sessionLog?.end(client.sessionLogId);
    client.peer = null;
    peer.peer = null;
    client.sessionLogId = null;
    peer.sessionLogId = null;
    send(peer, { type: 'session-ended' });
    // The technician's history now shows the session's duration (sendHistory skips the side
    // without an account, and a closed socket).
    sendHistory(client);
    sendHistory(peer);
  }

  function handleMessage(client: Client, message: ClientMessage): void {
    switch (message.type) {
      case 'register-host': {
        client.hostId ??= hostIdFor(message.deviceKey);
        hosts.set(client.hostId, client);
        send(client, { type: 'registered', id: client.hostId });
        break;
      }

      case 'connect-request': {
        if (accounts && !client.user) {
          reject(client, 'login-required');
          return;
        }
        if (isRateLimited(client)) {
          reject(client, 'rate-limited');
          return;
        }
        if (client.peer || client.pendingHost) {
          reject(client, 'busy');
          return;
        }
        const host = hosts.get(message.targetId);
        if (!host || host === client) {
          reject(client, 'unknown-device');
          return;
        }
        if (host.peer || host.pendingViewer) {
          reject(client, 'busy');
          return;
        }

        host.pendingViewer = client;
        client.pendingHost = host;
        // The password is checked by the host itself: the server only relays it, never stores it.
        send(host, {
          type: 'connect-request',
          password: message.password,
          // From the verified account: a scammer can't pretend to be someone else's support.
          viewerName: client.user?.displayName ?? message.viewerName ?? '?',
          ...iceServersField(),
        });
        break;
      }

      case 'connect-response': {
        const viewer = client.pendingViewer;
        if (!viewer) return;
        client.pendingViewer = null;
        viewer.pendingHost = null;

        if (message.accepted) {
          client.peer = viewer;
          viewer.peer = client;
          const hostName = message.hostName || undefined;
          if (sessionLog && viewer.user && client.hostId) {
            const id = sessionLog.start(viewer.user, client.hostId, hostName ?? null);
            client.sessionLogId = id;
            viewer.sessionLogId = id;
          }
          send(viewer, { type: 'accepted', ...iceServersField(), hostName });
        } else {
          reject(viewer, message.reason ?? 'declined');
        }
        break;
      }

      case 'cancel-request': {
        const host = client.pendingHost;
        if (!host) return;
        host.pendingViewer = null;
        client.pendingHost = null;
        send(host, { type: 'request-cancelled' });
        break;
      }

      case 'signal': {
        // Relayed only between the two peers of an accepted session.
        send(client.peer, { type: 'signal', data: message.data });
        break;
      }

      case 'end-session':
        endSession(client);
        break;

      case 'ping':
        send(client, { type: 'pong' });
        break;

      case 'login':
        void login(client, message.username, message.password);
        break;

      case 'authenticate': {
        if (!accounts) {
          send(client, { type: 'login-failed', reason: 'unavailable' });
          return;
        }
        if (isRateLimited(client)) {
          send(client, { type: 'login-failed', reason: 'rate-limited' });
          return;
        }
        const user = accounts.authenticate(message.token);
        client.user = user;
        client.token = user ? message.token : null;
        send(
          client,
          user
            ? { type: 'logged-in', username: user.username, displayName: user.displayName }
            : { type: 'login-failed', reason: 'expired' },
        );
        break;
      }

      case 'logout':
        if (client.token) accounts?.logout(client.token);
        client.user = null;
        client.token = null;
        break;

      case 'get-history':
        sendHistory(client);
        break;

      case 'rename-session':
        if (client.user && sessionLog?.rename(client.user.id, message.id, message.label)) {
          sendHistory(client);
        }
        break;
    }
  }

  /** Checking a password is slow on purpose (argon2id): done without blocking other apps. */
  async function login(client: Client, username: string, password: string): Promise<void> {
    if (!accounts) {
      send(client, { type: 'login-failed', reason: 'unavailable' });
      return;
    }
    if (isRateLimited(client)) {
      send(client, { type: 'login-failed', reason: 'rate-limited' });
      return;
    }
    const result = await accounts.login(username, password);
    if (!result.ok) {
      send(client, { type: 'login-failed', reason: result.reason });
      return;
    }
    client.user = result.user;
    client.token = result.token;
    send(client, {
      type: 'logged-in',
      username: result.user.username,
      displayName: result.user.displayName,
      token: result.token,
      expiresAt: result.expiresAt,
    });
  }

  function handleClose(client: Client): void {
    clients.delete(client.socket);
    if (client.hostId) hosts.delete(client.hostId);

    const viewer = client.pendingViewer;
    if (viewer) {
      viewer.pendingHost = null;
      reject(viewer, 'host-disconnected');
    }
    const host = client.pendingHost;
    if (host) {
      host.pendingViewer = null;
      send(host, { type: 'request-cancelled' });
    }
    endSession(client);
  }

  wss.on('connection', (socket) => {
    const client: Client = {
      socket,
      hostId: null,
      peer: null,
      pendingViewer: null,
      pendingHost: null,
      attempts: [],
      user: null,
      token: null,
      sessionLogId: null,
      isAlive: true,
    };
    clients.set(socket, client);

    socket.on('pong', () => {
      client.isAlive = true;
    });
    socket.on('message', (data, isBinary) => {
      if (isBinary) return;
      // eslint-disable-next-line @typescript-eslint/no-base-to-string -- text frames are Buffers
      const message = parseClientMessage(data.toString());
      if (message) handleMessage(client, message);
    });
    socket.on('close', () => {
      handleClose(client);
    });
  });

  // Detects dead connections (unplugged cable, sleeping laptop...).
  const heartbeat = setInterval(() => {
    for (const client of clients.values()) {
      if (!client.isAlive) {
        client.socket.terminate();
        continue;
      }
      client.isAlive = false;
      client.socket.ping();
    }
  }, HEARTBEAT_INTERVAL_MS);

  return new Promise((resolve, reject) => {
    wss.once('error', reject);
    wss.once('listening', () => {
      const address = wss.address();
      resolve({
        port: address !== null && typeof address === 'object' ? address.port : port,
        close: () =>
          new Promise((done) => {
            clearInterval(heartbeat);
            for (const client of clients.values()) client.socket.terminate();
            wss.close(() => {
              done();
            });
          }),
      });
    });
  });
}
