import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/**
 * Tables, created on first start. `IF NOT EXISTS`: running it again on an existing database
 * changes nothing. A later version that changes a table will add a numbered migration.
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
`;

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
  return db;
}
