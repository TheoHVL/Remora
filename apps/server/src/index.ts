import { PROTOCOL_VERSION } from '@remora/shared';
import { startSignalingServer } from './signaling.js';
import { turnConfigFromEnv } from './turn-credentials.js';

const port = Number(process.env.PORT ?? 8080);
const turn = turnConfigFromEnv(process.env);

const server = await startSignalingServer(port, { turn });
console.log(
  `Remora signaling server (protocol v${PROTOCOL_VERSION}) listening on port ${server.port}`,
);
// The secret itself is never logged.
console.log(
  turn ? `STUN/TURN: ${turn.host}` : 'STUN/TURN: not configured (direct connections only)',
);

// Ctrl+C or `docker stop`: close connections cleanly before exiting.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void server.close().then(() => process.exit(0));
  });
}
