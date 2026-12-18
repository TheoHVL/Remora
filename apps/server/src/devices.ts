import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { DeviceId } from '@remora/shared';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A device key is 256 random bits: a plain SHA-256 is enough (no password to slow down). */
function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

/**
 * Permanent IDs. The app keeps a secret key (encrypted by the system) and sends it when it
 * connects; the server finds the ID that goes with it. Knowing an ID is not enough to take
 * it: only the app that holds the key gets it.
 */
export class Devices {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * The ID of the device that holds `key`. A new device gets one from `newId`, which must
   * return an ID used by nobody (see `isKnown`).
   */
  idForKey(key: string, newId: () => DeviceId): DeviceId {
    const keyHash = hashKey(key);
    const row = this.db.prepare('SELECT id FROM devices WHERE key_hash = ?').get(keyHash) as
      { id: string } | undefined;
    if (row) {
      this.db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(this.now(), row.id);
      return row.id;
    }
    const id = newId();
    this.db
      .prepare('INSERT INTO devices (id, key_hash, created_at, last_seen_at) VALUES (?, ?, ?, ?)')
      .run(id, keyHash, this.now(), this.now());
    return id;
  }

  /** Whether `id` belongs to a device, even one that is offline. */
  isKnown(id: DeviceId): boolean {
    return this.db.prepare('SELECT 1 FROM devices WHERE id = ?').get(id) !== undefined;
  }

  /**
   * Forgets the devices not seen for `days` days (GDPR: limited retention). If one comes
   * back, it simply gets a new ID. Returns how many were forgotten.
   */
  purge(days: number): number {
    const result = this.db
      .prepare('DELETE FROM devices WHERE last_seen_at < ?')
      .run(this.now() - days * DAY_MS);
    return Number(result.changes);
  }
}
