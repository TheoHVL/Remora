/**
 * Technician account management, run on the server:
 *   node apps/server/dist/cli.js create-user <username> "<Display name>"
 *   node apps/server/dist/cli.js list-users
 *   node apps/server/dist/cli.js delete-user <username>
 *   node apps/server/dist/cli.js list-sessions [count]
 * The password is typed without being shown, never given on the command line (it would stay
 * in the shell history and be visible to other users with `ps`).
 */
import { createInterface } from 'node:readline';
import { Accounts } from './accounts.js';
import { databasePathFromEnv, openDatabase } from './database.js';
import { SessionLog, type SessionEntry } from './session-log.js';

const USAGE = `Usage:
  cli.js create-user <username> "<Display name>"
  cli.js list-users
  cli.js delete-user <username>
  cli.js list-sessions [count]`;

/** One line of the session log: start (UTC), duration, technician, device. */
function formatSession(entry: SessionEntry): string {
  const start = new Date(entry.startedAt).toISOString().slice(0, 16).replace('T', ' ');
  let duration = 'running or interrupted';
  if (entry.endedAt !== null) {
    const minutes = Math.round((entry.endedAt - entry.startedAt) / 60_000);
    duration = `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
  }
  const device = entry.hostName ? `${entry.hostId} (${entry.hostName})` : entry.hostId;
  const label = entry.label ? `\t"${entry.label}"` : '';
  return `${start} UTC\t${duration}\t${entry.username}\t${device}${label}`;
}

/** Lines of piped input (scripts, tests), read one after the other. */
let pipedLines: AsyncIterator<string> | null = null;

/** Reads one line without showing what is typed (only stars). Plain line when not a terminal. */
async function askHidden(question: string): Promise<string> {
  const input = process.stdin;
  if (!input.isTTY) {
    pipedLines ??= createInterface({ input })[Symbol.asyncIterator]();
    const line = await pipedLines.next();
    return line.done ? '' : line.value;
  }

  process.stdout.write(question);
  input.setRawMode(true);
  input.resume();
  input.setEncoding('utf8');
  let typed = '';
  return new Promise((resolve) => {
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          input.setRawMode(false);
          input.pause();
          input.off('data', onData);
          process.stdout.write('\n');
          resolve(typed);
          return;
        }
        if (char === '\u0003') {
          // Ctrl+C: raw mode doesn't stop the program by itself.
          input.setRawMode(false);
          process.stdout.write('\n');
          process.exit(130);
        }
        if (char === '\u007f' || char === '\b') {
          if (typed.length > 0) {
            typed = typed.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else {
          typed += char;
          process.stdout.write('*');
        }
      }
    };
    input.on('data', onData);
  });
}

async function main(args: string[]): Promise<number> {
  const [command, ...rest] = args;
  const db = openDatabase(databasePathFromEnv(process.env));
  const accounts = new Accounts(db);
  try {
    switch (command) {
      case 'create-user': {
        const [username, displayName] = rest;
        if (!username || !displayName || rest.length !== 2) break;
        const password = await askHidden('Password: ');
        const confirmation = await askHidden('Password again: ');
        if (password !== confirmation) {
          console.error('The two passwords are different.');
          return 1;
        }
        const user = await accounts.createUser(username, displayName, password);
        console.log(`User "${user.username}" created (shown as "${user.displayName}").`);
        return 0;
      }
      case 'list-users': {
        const users = accounts.listUsers();
        if (users.length === 0) console.log('No users.');
        for (const user of users) console.log(`${user.username}\t${user.displayName}`);
        return 0;
      }
      case 'delete-user': {
        const [username] = rest;
        if (!username || rest.length !== 1) break;
        if (!accounts.deleteUser(username)) {
          console.error(`No user "${username}".`);
          return 1;
        }
        console.log(`User "${username}" deleted and logged out everywhere.`);
        return 0;
      }
      case 'list-sessions': {
        const count = rest[0] === undefined ? 20 : Number(rest[0]);
        if (!Number.isInteger(count) || count < 1 || rest.length > 1) break;
        const entries = new SessionLog(db).recent(count);
        if (entries.length === 0) console.log('No sessions.');
        for (const entry of entries) console.log(formatSession(entry));
        return 0;
      }
    }
    console.error(USAGE);
    return 2;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return 1;
  } finally {
    db.close();
  }
}

process.exitCode = await main(process.argv.slice(2));
