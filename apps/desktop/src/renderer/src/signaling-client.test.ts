import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import { SignalingClient } from './signaling-client.js';

const FAST = { pingIntervalMs: 30, pongTimeoutMs: 60, reconnectDelayMs: 20 };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Fake signaling server. `answerPings` can be switched off to simulate a dead connection. */
function startServer(answerPings: boolean) {
  const state = { answerPings, connections: 0 };
  const wss = new WebSocketServer({ port: 0 });
  wss.on('connection', (socket) => {
    state.connections += 1;
    socket.on('message', (data) => {
      // eslint-disable-next-line @typescript-eslint/no-base-to-string -- text frames are Buffers
      const text = data.toString();
      if (state.answerPings && text === JSON.stringify({ type: 'ping' })) {
        socket.send(JSON.stringify({ type: 'pong' }));
      }
    });
  });
  const address = wss.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return { wss, state, url: `ws://localhost:${port}` };
}

function startClient(url: string) {
  const events: string[] = [];
  const client = new SignalingClient(
    url,
    {
      onOnline: () => events.push('online'),
      onOffline: () => events.push('offline'),
      onMessage: (message) => events.push(message.type),
    },
    FAST,
  );
  client.connect();
  return { client, events };
}

let server: ReturnType<typeof startServer> | undefined;
let client: SignalingClient | undefined;

afterEach(() => {
  client?.setUrl('ws://127.0.0.1:1'); // stops pinging the test server
  server?.wss.close();
});

describe('SignalingClient liveness check', () => {
  it('stays online while the server answers, without showing the pongs', async () => {
    server = startServer(true);
    const started = startClient(server.url);
    client = started.client;
    await sleep(300);
    expect(started.events).toEqual(['online']);
  });

  it('reconnects when the server stops answering (silently dead connection)', async () => {
    server = startServer(true);
    const started = startClient(server.url);
    client = started.client;
    await sleep(100);
    server.state.answerPings = false;
    await sleep(250);
    expect(started.events.slice(0, 3)).toEqual(['online', 'offline', 'online']);
    expect(server.state.connections).toBeGreaterThan(1);
  });

  it('does not disconnect from an older server that ignores pings', async () => {
    server = startServer(false);
    const started = startClient(server.url);
    client = started.client;
    await sleep(300);
    expect(started.events).toEqual(['online']);
  });
});
