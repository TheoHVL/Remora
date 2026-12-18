import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { parseServerMessage, type ClientMessage, type ServerMessage } from '@remora/shared';
import { Accounts } from './accounts.js';
import { openDatabase } from './database.js';
import { Devices } from './devices.js';
import { SessionLog } from './session-log.js';
import { startSignalingServer, type SignalingServer } from './signaling.js';

/** A fake desktop app: sends messages and waits for the server's answers, in order. */
class TestClient {
  private readonly inbox: ServerMessage[] = [];
  private readonly waiters: ((message: ServerMessage) => void)[] = [];

  private constructor(private readonly socket: WebSocket) {
    socket.on('message', (data) => {
      // eslint-disable-next-line @typescript-eslint/no-base-to-string -- text frames are Buffers
      const message = parseServerMessage(data.toString());
      if (!message) throw new Error('Server sent an invalid message');
      const waiter = this.waiters.shift();
      if (waiter) waiter(message);
      else this.inbox.push(message);
    });
  }

  static connect(port: number): Promise<TestClient> {
    const socket = new WebSocket(`ws://localhost:${port}`);
    return new Promise((resolve, reject) => {
      socket.once('open', () => {
        resolve(new TestClient(socket));
      });
      socket.once('error', reject);
    });
  }

  send(message: ClientMessage | Record<string, unknown>): void {
    this.socket.send(JSON.stringify(message));
  }

  sendRaw(text: string): void {
    this.socket.send(text);
  }

  next(): Promise<ServerMessage> {
    const message = this.inbox.shift();
    if (message) return Promise.resolve(message);
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  close(): void {
    this.socket.close();
  }
}

let server: SignalingServer;
let host: TestClient;
let viewer: TestClient;
let hostId: string;

const request = (password = 'secret') =>
  ({ type: 'connect-request', targetId: hostId, password, viewerName: 'IT support' }) as const;

beforeEach(async () => {
  server = await startSignalingServer(0); // port 0 = any free port
  host = await TestClient.connect(server.port);
  viewer = await TestClient.connect(server.port);

  host.send({ type: 'register-host' });
  const registered = await host.next();
  if (registered.type !== 'registered') throw new Error('Host registration failed');
  hostId = registered.id;
});

afterEach(async () => {
  await server.close();
});

describe('registration', () => {
  it('gives the host a 9-digit ID', () => {
    expect(hostId).toMatch(/^\d{9}$/);
  });

  it('keeps the same ID if the host registers twice', async () => {
    host.send({ type: 'register-host' });
    expect(await host.next()).toEqual({ type: 'registered', id: hostId });
  });
});

describe('liveness check', () => {
  it('answers ping with pong', async () => {
    viewer.send({ type: 'ping' });
    expect(await viewer.next()).toEqual({ type: 'pong' });
  });
});

describe('connection request', () => {
  it('rejects an unknown device', async () => {
    viewer.send({ ...request(), targetId: '000000000' });
    expect(await viewer.next()).toEqual({ type: 'rejected', reason: 'unknown-device' });
  });

  it('forwards the password and name to the host', async () => {
    viewer.send(request('my-password'));
    expect(await host.next()).toEqual({
      type: 'connect-request',
      password: 'my-password',
      viewerName: 'IT support',
    });
  });

  it('tells the viewer when the host declines', async () => {
    viewer.send(request());
    await host.next();
    host.send({ type: 'connect-response', accepted: false, reason: 'wrong-password' });
    expect(await viewer.next()).toEqual({ type: 'rejected', reason: 'wrong-password' });
  });

  it('refuses a second viewer while a request is pending', async () => {
    const other = await TestClient.connect(server.port);
    viewer.send(request());
    await host.next();
    other.send(request());
    expect(await other.next()).toEqual({ type: 'rejected', reason: 'busy' });
  });

  it('notifies the host when the viewer cancels', async () => {
    viewer.send(request());
    await host.next();
    viewer.send({ type: 'cancel-request' });
    expect(await host.next()).toEqual({ type: 'request-cancelled' });
  });

  it('limits the number of attempts per minute', async () => {
    for (let i = 0; i < 5; i++) {
      viewer.send({ ...request(), targetId: '000000000' });
      await viewer.next();
    }
    viewer.send(request());
    expect(await viewer.next()).toEqual({ type: 'rejected', reason: 'rate-limited' });
  });
});

describe('session', () => {
  beforeEach(async () => {
    viewer.send(request());
    await host.next();
    host.send({ type: 'connect-response', accepted: true });
    expect(await viewer.next()).toEqual({ type: 'accepted' });
  });

  it('relays WebRTC signals in both directions', async () => {
    const offer = { sdp: { type: 'offer', sdp: 'v=0...' } } as const;
    const answer = { sdp: { type: 'answer', sdp: 'v=0...' } } as const;

    host.send({ type: 'signal', data: offer });
    expect(await viewer.next()).toEqual({ type: 'signal', data: offer });
    viewer.send({ type: 'signal', data: answer });
    expect(await host.next()).toEqual({ type: 'signal', data: answer });
  });

  it('notifies the other peer when the session ends', async () => {
    viewer.send({ type: 'end-session' });
    expect(await host.next()).toEqual({ type: 'session-ended' });
  });

  it('notifies the other peer when one of them disconnects', async () => {
    host.close();
    expect(await viewer.next()).toEqual({ type: 'session-ended' });
  });
});

describe('robustness', () => {
  it('ignores invalid messages and keeps working', async () => {
    viewer.sendRaw('{not json');
    viewer.send({ type: 'hack-the-server' });
    viewer.send({ type: 'signal', data: { sdp: 'not an object' } });

    viewer.send({ ...request(), targetId: '000000000' });
    expect(await viewer.next()).toEqual({ type: 'rejected', reason: 'unknown-device' });
  });

  it('does not relay signals outside of a session', async () => {
    viewer.send({ type: 'signal', data: { sdp: { type: 'offer', sdp: 'x' } } });
    host.send({ type: 'register-host' });
    // The next message the host receives is the answer to its own request, not the signal.
    expect((await host.next()).type).toBe('registered');
  });
});

describe('STUN/TURN credentials', () => {
  let turnServer: SignalingServer;
  let turnHost: TestClient;
  let turnViewer: TestClient;

  beforeEach(async () => {
    turnServer = await startSignalingServer(0, {
      turn: { secret: 'test-secret', host: 'turn.example.com' },
    });
    turnHost = await TestClient.connect(turnServer.port);
    turnViewer = await TestClient.connect(turnServer.port);
    turnHost.send({ type: 'register-host' });
    const registered = await turnHost.next();
    if (registered.type !== 'registered') throw new Error('Host registration failed');
    turnViewer.send({ ...request(), targetId: registered.id });
  });

  afterEach(async () => {
    await turnServer.close();
  });

  it('gives the host STUN/TURN servers with the connection request', async () => {
    const message = await turnHost.next();
    expect(message.type).toBe('connect-request');
    if (message.type !== 'connect-request') return;
    expect(message.iceServers).toHaveLength(2);
    expect(message.iceServers?.[1]?.username).toMatch(/^\d+:remora$/);
  });

  it('gives the viewer STUN/TURN servers once accepted, never the secret', async () => {
    await turnHost.next();
    turnHost.send({ type: 'connect-response', accepted: true });
    const message = await turnViewer.next();
    expect(message.type).toBe('accepted');
    if (message.type !== 'accepted') return;
    expect(message.iceServers?.[1]?.credential).toBeTruthy();
    expect(JSON.stringify(message)).not.toContain('test-secret');
  });

  it('gives nothing to a rejected viewer', async () => {
    await turnHost.next();
    turnHost.send({ type: 'connect-response', accepted: false, reason: 'wrong-password' });
    expect(await turnViewer.next()).toEqual({ type: 'rejected', reason: 'wrong-password' });
  });
});

describe('technician login', () => {
  const PASSWORD = 'correct horse battery';
  let accountServer: SignalingServer;
  let app: TestClient;

  beforeEach(async () => {
    const accounts = new Accounts(openDatabase(':memory:'));
    await accounts.createUser('alice', 'Alice Martin', PASSWORD);
    accountServer = await startSignalingServer(0, { accounts });
    app = await TestClient.connect(accountServer.port);
  });

  afterEach(async () => {
    await accountServer.close();
  });

  it('gives a token, then accepts it after a reconnection', async () => {
    app.send({ type: 'login', username: 'alice', password: PASSWORD });
    const loggedIn = await app.next();
    if (loggedIn.type !== 'logged-in' || !loggedIn.token) throw new Error('login failed');
    expect(loggedIn.displayName).toBe('Alice Martin');

    const again = await TestClient.connect(accountServer.port);
    again.send({ type: 'authenticate', token: loggedIn.token });
    expect(await again.next()).toEqual({
      type: 'logged-in',
      username: 'alice',
      displayName: 'Alice Martin',
    });
  });

  it('refuses a wrong password without saying whether the user exists', async () => {
    app.send({ type: 'login', username: 'alice', password: 'wrong password!' });
    expect(await app.next()).toEqual({ type: 'login-failed', reason: 'invalid' });
  });

  it('refuses a token after logout', async () => {
    app.send({ type: 'login', username: 'alice', password: PASSWORD });
    const loggedIn = await app.next();
    if (loggedIn.type !== 'logged-in' || !loggedIn.token) throw new Error('login failed');
    app.send({ type: 'logout' });

    const again = await TestClient.connect(accountServer.port);
    again.send({ type: 'authenticate', token: loggedIn.token });
    expect(await again.next()).toEqual({ type: 'login-failed', reason: 'expired' });
  });

  it('is unavailable on a server without accounts', async () => {
    viewer.send({ type: 'login', username: 'alice', password: PASSWORD });
    expect(await viewer.next()).toEqual({ type: 'login-failed', reason: 'unavailable' });
  });
});

describe('sessions with technician accounts', () => {
  const PASSWORD = 'correct horse battery';
  let accountServer: SignalingServer;
  let sessionLog: SessionLog;
  let accountHost: TestClient;
  let technician: TestClient;
  let accountHostId: string;

  beforeEach(async () => {
    const db = openDatabase(':memory:');
    const accounts = new Accounts(db);
    sessionLog = new SessionLog(db);
    await accounts.createUser('alice', 'Alice Martin', PASSWORD);
    accountServer = await startSignalingServer(0, { accounts, sessionLog });
    accountHost = await TestClient.connect(accountServer.port);
    technician = await TestClient.connect(accountServer.port);
    accountHost.send({ type: 'register-host' });
    const registered = await accountHost.next();
    if (registered.type !== 'registered') throw new Error('Host registration failed');
    accountHostId = registered.id;
  });

  afterEach(async () => {
    await accountServer.close();
  });

  async function logIn(): Promise<void> {
    technician.send({ type: 'login', username: 'alice', password: PASSWORD });
    expect((await technician.next()).type).toBe('logged-in');
  }

  it('refuses a connection request before login', async () => {
    technician.send({ type: 'connect-request', targetId: accountHostId, password: 'secret' });
    expect(await technician.next()).toEqual({ type: 'rejected', reason: 'login-required' });
  });

  it("shows the host the account's name, not the name sent by the app", async () => {
    await logIn();
    technician.send({ ...request(), targetId: accountHostId, viewerName: 'Microsoft Support' });
    const message = await accountHost.next();
    expect(message.type === 'connect-request' && message.viewerName).toBe('Alice Martin');
  });

  it('records who controlled which device, and when the session ended', async () => {
    await logIn();
    technician.send({ ...request(), targetId: accountHostId });
    await accountHost.next();
    accountHost.send({ type: 'connect-response', accepted: true });
    await technician.next();

    expect(sessionLog.recent(10)).toMatchObject([
      { username: 'alice', hostId: accountHostId, endedAt: null },
    ]);
    technician.send({ type: 'end-session' });
    expect(await accountHost.next()).toEqual({ type: 'session-ended' });
    expect(sessionLog.recent(10)[0]?.endedAt).toEqual(expect.any(Number));
  });
  it("gives the technician the computer's name and their history", async () => {
    await logIn();
    technician.send({ ...request(), targetId: accountHostId });
    await accountHost.next();
    accountHost.send({ type: 'connect-response', accepted: true, hostName: 'PC-ACCUEIL' });
    expect(await technician.next()).toMatchObject({ type: 'accepted', hostName: 'PC-ACCUEIL' });

    technician.send({ type: 'end-session' });
    const history = await technician.next();
    if (history.type !== 'history') throw new Error('History expected');
    expect(history.entries).toMatchObject([
      { hostId: accountHostId, hostName: 'PC-ACCUEIL', label: null },
    ]);
    expect(history.entries[0]?.endedAt).toEqual(expect.any(Number));

    const id = history.entries[0]?.id ?? 0;
    technician.send({ type: 'rename-session', id, label: 'Mrs Smith' });
    expect(await technician.next()).toMatchObject({
      type: 'history',
      entries: [{ id, label: 'Mrs Smith' }],
    });
  });

  it('gives no history without an account', async () => {
    accountHost.send({ type: 'get-history' });
    accountHost.send({ type: 'ping' });
    expect(await accountHost.next()).toEqual({ type: 'pong' });
  });
});

describe('permanent IDs', () => {
  const KEY = 'k'.repeat(43);
  let idServer: SignalingServer;

  beforeEach(async () => {
    idServer = await startSignalingServer(0, { devices: new Devices(openDatabase(':memory:')) });
  });

  afterEach(async () => {
    await idServer.close();
  });

  async function register(deviceKey?: string): Promise<{ client: TestClient; id: string }> {
    const client = await TestClient.connect(idServer.port);
    client.send({ type: 'register-host', ...(deviceKey ? { deviceKey } : {}) });
    const message = await client.next();
    if (message.type !== 'registered') throw new Error('Registration failed');
    return { client, id: message.id };
  }

  it('gives the same ID back to the app that holds the key, after a reconnection', async () => {
    const first = await register(KEY);
    first.client.close();
    await new Promise((resolve) => setTimeout(resolve, 50)); // the server sees the close
    const second = await register(KEY);
    expect(second.id).toBe(first.id);
  });

  it('never gives an online ID to a second app with the same key', async () => {
    const first = await register(KEY);
    const copy = await register(KEY);
    expect(copy.id).not.toBe(first.id);
  });

  it('gives a temporary ID to an app without a key', async () => {
    const first = await register();
    first.client.close();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect((await register()).id).not.toBe(first.id);
  });
});
