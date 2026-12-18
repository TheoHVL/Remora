import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Tables, created on first start. `IF NOT EXISTS`: running it again on an existing database
 * changes nothing. Columns added later are in ADDED_COLUMNS.
 */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    username      TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    display_name  TEXT    NOT NULL,
    password_hash TEXT    NOT NULL,
    created_at    INTEGER NOT NULL
  );

  -- Only a hash of each token is stored: a stolen copy of the database can't be used to log in.
  CREATE TABLE IF NOT EXISTS auth_tokens (
    token_hash TEXT    PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );

  -- Who took control of which device. The username is copied: the entry stays readable if
  -- the account is deleted (user_id then becomes NULL).
  CREATE TABLE IF NOT EXISTS sessions_log (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    username   TEXT    NOT NULL,
    host_id    TEXT    NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at   INTEGER
  );
  CREATE INDEX IF NOT EXISTS sessions_log_by_user ON sessions_log (user_id, started_at);

  -- Permanent IDs: each app proves who it is with a secret key made on its first launch.
  -- Only the key's SHA-256 is stored: a stolen copy of the database can't take over an ID.
  CREATE TABLE IF NOT EXISTS devices (
    id           TEXT    PRIMARY KEY,
    key_hash     TEXT    NOT NULL UNIQUE,
    created_at   INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
  );
`;

/**
 * Columns added after the first version, for databases created before them. SQLite has no
 * "ADD COLUMN IF NOT EXISTS": the existing columns are read first.
 */
const ADDED_COLUMNS: readonly { table: string; column: string; definition: string }[] = [
  // Name of the helped computer, sent by it once its user accepted.
  { table: 'sessions_log', column: 'host_name', definition: 'TEXT' },
  // Label the technician gave to the session.
  { table: 'sessions_log', column: 'label', definition: 'TEXT' },
];

function addMissingColumns(db: DatabaseSync): void {
  for (const { table, column, definition } of ADDED_COLUMNS) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!columns.some((existing) => existing.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }
}

/** Where the database file is: `DATABASE_PATH`, or `data/remora.db` next to where it runs. */
export function databasePathFromEnv(env: NodeJS.ProcessEnv): string {
  return env.DATABASE_PATH ?? 'data/remora.db';
}

/**
 * Opens (or creates) the server's database. `:memory:` gives a temporary one (tests).
 * SQLite is built into Node.js: no native module to compile.
 */
export function openDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  // Deleting a user also deletes their tokens (ON DELETE CASCADE): off by default in SQLite.
  db.exec('PRAGMA foreign_keys = ON;');
  // Readers don't block the writer: better when the CLI and the server use the base together.
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  addMissingColumns(db);
  return db;
}
