import { parseServerMessage, type ClientMessage, type ServerMessage } from '@remora/shared';

const RECONNECT_DELAY_MS = 3_000;

export interface SignalingCallbacks {
  onOnline(): void;
  onOffline(): void;
  onMessage(message: ServerMessage): void;
}

/** Connection to the signaling server, re-established automatically when lost. */
export class SignalingClient {
  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private url: string,
    private readonly callbacks: SignalingCallbacks,
  ) {}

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

    // Each listener first checks that `socket` is still THE current one: after setUrl(),
    // the old connection may still send events, which must be ignored.
    socket.addEventListener('open', () => {
      if (this.socket === socket) this.callbacks.onOnline();
    });

    socket.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (this.socket !== socket || typeof event.data !== 'string') return;
      const message = parseServerMessage(event.data);
      if (message) this.callbacks.onMessage(message);
    });

    socket.addEventListener('close', () => {
      if (this.socket !== socket) return; // replaced on purpose by setUrl()
      this.socket = null;
      this.callbacks.onOffline();
      this.scheduleReconnect();
    });
  }

  /** Switches to another server right away: the current connection is closed. */
  setUrl(url: string): void {
    this.url = url;
    const previous = this.socket;
    this.socket = null;
    previous?.close();
    this.callbacks.onOffline();
    this.connect();
  }

  private scheduleReconnect(): void {
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, RECONNECT_DELAY_MS);
  }

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }
}
