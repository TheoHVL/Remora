import { parseServerMessage, type ClientMessage, type ServerMessage } from '@remora/shared';

const RECONNECT_DELAY_MS = 3_000;
/** How often the app checks that the connection to the server is still alive. */
const PING_INTERVAL_MS = 15_000;
/** Without any answer from the server within this delay, the connection is considered dead. */
const PONG_TIMEOUT_MS = 10_000;

export interface SignalingCallbacks {
  onOnline(): void;
  onOffline(): void;
  onMessage(message: ServerMessage): void;
}

export interface SignalingTimings {
  reconnectDelayMs: number;
  pingIntervalMs: number;
  pongTimeoutMs: number;
}

/**
 * Connection to the signaling server, re-established automatically when lost.
 *
 * A WebSocket can die silently: when the computer changes network (Wi-Fi -> 4G) or wakes up
 * from sleep, no "close" event arrives and messages sent are lost without any error. The app
 * therefore sends a `ping` regularly and reconnects if the server does not answer in time.
 */
export class SignalingClient {
  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private pongTimer: ReturnType<typeof setTimeout> | undefined;
  /** Older servers do not know `ping`: the check is only enforced once a `pong` was received. */
  private serverAnswersPings = false;
  private readonly timings: SignalingTimings;

  constructor(
    private url: string,
    private readonly callbacks: SignalingCallbacks,
    timings: Partial<SignalingTimings> = {},
  ) {
    this.timings = {
      reconnectDelayMs: RECONNECT_DELAY_MS,
      pingIntervalMs: PING_INTERVAL_MS,
      pongTimeoutMs: PONG_TIMEOUT_MS,
      ...timings,
    };
  }

  connect(): void {
    clearTimeout(this.reconnectTimer);
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.url);
    } catch (error) {
      // Malformed address: stay offline and try again later (the user can fix it meanwhile).
      console.error('Invalid server address', error);
      this.callbacks.onOffline();
      this.scheduleReconnect();
      return;
    }
    this.socket = socket;
    this.serverAnswersPings = false;

    // Each listener first checks that `socket` is still THE current one: after setUrl()
    // or a dead connection, the old socket may still send events, which must be ignored.
    socket.addEventListener('open', () => {
      if (this.socket !== socket) return;
      this.startPinging(socket);
      this.callbacks.onOnline();
    });

    socket.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (this.socket !== socket || typeof event.data !== 'string') return;
      // Any message proves that the connection is alive.
      clearTimeout(this.pongTimer);
      this.pongTimer = undefined;
      const message = parseServerMessage(event.data);
      if (message?.type === 'pong') {
        this.serverAnswersPings = true;
      } else if (message) {
        this.callbacks.onMessage(message);
      }
    });

    socket.addEventListener('close', () => {
      if (this.socket !== socket) return; // replaced on purpose, or already handled
      this.drop();
    });
  }

  /** Switches to another server right away: the current connection is closed. */
  setUrl(url: string): void {
    this.url = url;
    const previous = this.socket;
    this.socket = null;
    this.stopPinging();
    previous?.close();
    this.callbacks.onOffline();
    this.connect();
  }

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  private startPinging(socket: WebSocket): void {
    this.stopPinging();
    const ping = () => {
      this.send({ type: 'ping' });
      if (this.serverAnswersPings && this.pongTimer === undefined) {
        this.pongTimer = setTimeout(() => {
          if (this.socket === socket) {
            console.warn('No answer from the server: reconnecting');
            this.drop();
          }
        }, this.timings.pongTimeoutMs);
      }
    };
    ping(); // right away, to learn whether the server answers pings
    this.pingTimer = setInterval(ping, this.timings.pingIntervalMs);
  }

  private stopPinging(): void {
    clearInterval(this.pingTimer);
    clearTimeout(this.pongTimer);
    this.pingTimer = undefined;
    this.pongTimer = undefined;
  }

  /** Forgets the current connection (closing it if possible) and reconnects later. */
  private drop(): void {
    const socket = this.socket;
    this.socket = null;
    this.stopPinging();
    // On a dead connection close() may never complete: its events are ignored anyway.
    socket?.close();
    this.callbacks.onOffline();
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, this.timings.reconnectDelayMs);
  }
}
