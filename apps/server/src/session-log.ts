import type { DatabaseSync } from 'node:sqlite';
import type { User } from './accounts.js';

/** One session, as shown by `cli.js list-sessions`. */
export interface SessionEntry {
  id: number;
  /** Copied at the start: the entry stays readable if the account is deleted later. */
  username: string;
  hostId: string;
  /** Unix time in milliseconds. */
  startedAt: number;
  /** `null` while the session is running (or if the server stopped during it). */
  endedAt: number | null;
}

interface SessionRow {
  id: number;
  username: string;
  host_id: string;
  started_at: number;
  ended_at: number | null;
}

/** Who took control of which device, and when: kept on the server for accountability. */
export class SessionLog {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records the start of a session and returns its number, used to record its end. */
  start(user: User, hostId: string): number {
    const result = this.db
      .prepare(
        'INSERT INTO sessions_log (user_id, username, host_id, started_at) VALUES (?, ?, ?, ?)',
      )
      .run(user.id, user.username, hostId, this.now());
    return Number(result.lastInsertRowid);
  }

  end(id: number): void {
    this.db
      .prepare('UPDATE sessions_log SET ended_at = ? WHERE id = ? AND ended_at IS NULL')
      .run(this.now(), id);
  }

  /** Most recent sessions first. */
  recent(limit: number): SessionEntry[] {
    const rows = this.db
      .prepare(
        `SELECT id, username, host_id, started_at, ended_at
         FROM sessions_log ORDER BY started_at DESC, id DESC LIMIT ?`,
      )
      .all(limit) as unknown as SessionRow[];
    return rows.map((row) => ({
      id: row.id,
      username: row.username,
      hostId: row.host_id,
      startedAt: row.started_at,
      endedAt: row.ended_at,
    }));
  }
}
