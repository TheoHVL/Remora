import type { DatabaseSync } from 'node:sqlite';
import { MAX_HISTORY_ENTRIES, type HistoryEntry } from '@remora/shared';
import type { User } from './accounts.js';

/** How long sessions are kept when SESSION_LOG_RETENTION_DAYS is not set: one year. */
export const DEFAULT_RETENTION_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

/** One session, as shown by `cli.js list-sessions`. */
export interface SessionEntry extends HistoryEntry {
  /** Copied at the start: the entry stays readable if the account is deleted later. */
  username: string;
}

interface SessionRow {
  id: number;
  username: string;
  host_id: string;
  host_name: string | null;
  label: string | null;
  started_at: number;
  ended_at: number | null;
}

const COLUMNS = 'id, username, host_id, host_name, label, started_at, ended_at';

function toEntry(row: SessionRow): SessionEntry {
  return {
    id: row.id,
    username: row.username,
    hostId: row.host_id,
    hostName: row.host_name,
    label: row.label,
    startedAt: row.started_at,
    endedAt: row.ended_at,
  };
}

/**
 * How many days to keep sessions, from SESSION_LOG_RETENTION_DAYS. Personal data may only be
 * kept as long as needed (GDPR, art. 5.1.e): past this, sessions are deleted automatically.
 */
export function retentionDaysFromEnv(env: NodeJS.ProcessEnv): number {
  const days = Number(env.SESSION_LOG_RETENTION_DAYS);
  return Number.isInteger(days) && days > 0 ? days : DEFAULT_RETENTION_DAYS;
}

/**
 * Who took control of which device, and when: kept on the server so that each intervention
 * can be traced (not to measure the technicians' work).
 */
export class SessionLog {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Records the start of a session and returns its number, used to record its end. The session
   * takes the name this technician last gave the device, if any.
   */
  start(user: User, hostId: string, hostName: string | null = null): number {
    const result = this.db
      .prepare(
        `INSERT INTO sessions_log (user_id, username, host_id, host_name, label, started_at)
         VALUES (?, ?, ?, ?,
           (SELECT label FROM sessions_log WHERE user_id = ? AND host_id = ?
            ORDER BY started_at DESC, id DESC LIMIT 1),
           ?)`,
      )
      .run(user.id, user.username, hostId, hostName || null, user.id, hostId, this.now());
    return Number(result.lastInsertRowid);
  }

  end(id: number): void {
    this.db
      .prepare('UPDATE sessions_log SET ended_at = ? WHERE id = ? AND ended_at IS NULL')
      .run(this.now(), id);
  }

  /** Most recent sessions first, all technicians (for the administrator's CLI). */
  recent(limit: number): SessionEntry[] {
    const rows = this.db
      .prepare(`SELECT ${COLUMNS} FROM sessions_log ORDER BY started_at DESC, id DESC LIMIT ?`)
      .all(limit) as unknown as SessionRow[];
    return rows.map(toEntry);
  }

  /** A technician's own sessions, most recent first: what their app shows them. */
  forUser(userId: number, limit = MAX_HISTORY_ENTRIES): SessionEntry[] {
    const rows = this.db
      .prepare(
        `SELECT ${COLUMNS} FROM sessions_log WHERE user_id = ?
         ORDER BY started_at DESC, id DESC LIMIT ?`,
      )
      .all(userId, Math.min(limit, MAX_HISTORY_ENTRIES)) as unknown as SessionRow[];
    return rows.map(toEntry);
  }

  /**
   * Names the device of one of this technician's sessions: the name goes on all their sessions
   * with that device, and on the next ones (see `start`). Other technicians' names are kept.
   * An empty label clears it. Returns whether a session was changed.
   */
  rename(userId: number, id: number, label: string): boolean {
    const result = this.db
      .prepare(
        `UPDATE sessions_log SET label = ?
         WHERE user_id = ?
           AND host_id = (SELECT host_id FROM sessions_log WHERE id = ? AND user_id = ?)`,
      )
      .run(label.trim() || null, userId, id, userId);
    return Number(result.changes) > 0;
  }

  /** Deletes the sessions started more than `days` days ago. Returns how many were deleted. */
  purge(days: number): number {
    const result = this.db
      .prepare('DELETE FROM sessions_log WHERE started_at < ?')
      .run(this.now() - days * DAY_MS);
    return Number(result.changes);
  }
}
