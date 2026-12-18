import { PROTOCOL_VERSION } from '@remora/shared';
import { Accounts } from './accounts.js';
import { databasePathFromEnv, openDatabase } from './database.js';
import { Devices } from './devices.js';
import { retentionDaysFromEnv, SessionLog } from './session-log.js';
import { startSignalingServer } from './signaling.js';
import { turnConfigFromEnv } from './turn-credentials.js';

const port = Number(process.env.PORT ?? 8080);
const turn = turnConfigFromEnv(process.env);
const databasePath = databasePathFromEnv(process.env);
const db = openDatabase(databasePath);
const accounts = new Accounts(db);

const sessionLog = new SessionLog(db);
const devices = new Devices(db);

// Old sessions, and the IDs of devices not seen for as long, are deleted at start, then once
// a day (same retention period).
const retentionDays = retentionDaysFromEnv(process.env);
function purgeOldData(): void {
  const sessions = sessionLog.purge(retentionDays);
  const forgotten = devices.purge(retentionDays);
  if (sessions + forgotten > 0) {
    console.log(
      `Retention (${String(retentionDays)} days): ${String(sessions)} session(s) deleted, ` +
        `${String(forgotten)} device ID(s) forgotten`,
    );
  }
}
purgeOldData();
setInterval(purgeOldData, 24 * 60 * 60 * 1000).unref();

const server = await startSignalingServer(port, { turn, accounts, sessionLog, devices });
console.log(
  `Remora signaling server (protocol v${PROTOCOL_VERSION}) listening on port ${server.port}`,
);
// The secret itself is never logged.
console.log(
  turn ? `STUN/TURN: ${turn.host}` : 'STUN/TURN: not configured (direct connections only)',
);
const userCount = accounts.listUsers().length;
console.log(
  `Technician accounts: ${userCount} (${databasePath})` +
    (userCount === 0 ? ' - create one with: node apps/server/dist/cli.js create-user' : ''),
);

// Ctrl+C or `docker stop`: close connections cleanly before exiting.
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void server.close().then(() => {
      db.close();
      process.exit(0);
    });
  });
}
