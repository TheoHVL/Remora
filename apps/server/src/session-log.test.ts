import { beforeEach, describe, expect, it } from 'vitest';
import { Accounts, type User } from './accounts.js';
import { openDatabase } from './database.js';
import { DEFAULT_RETENTION_DAYS, retentionDaysFromEnv, SessionLog } from './session-log.js';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('SessionLog', () => {
  let time: number;
  let log: SessionLog;
  let alice: User;
  let bob: User;

  beforeEach(async () => {
    const db = openDatabase(':memory:');
    const accounts = new Accounts(db);
    alice = await accounts.createUser('alice', 'Alice Martin', 'correct horse battery');
    bob = await accounts.createUser('bob', 'Bob Durand', 'correct horse battery');
    time = 1_000 * DAY_MS;
    log = new SessionLog(db, () => time);
  });

  it('gives each technician only their own sessions, most recent first', () => {
    log.start(alice, '111111111', 'PC-ACCUEIL');
    time += 1000;
    log.start(bob, '222222222');
    time += 1000;
    log.start(alice, '333333333');

    expect(log.forUser(alice.id).map((entry) => entry.hostId)).toEqual(['333333333', '111111111']);
    expect(log.forUser(alice.id)[1]).toMatchObject({ hostName: 'PC-ACCUEIL', label: null });
  });

  it("lets a technician rename their own session, never someone else's", () => {
    const id = log.start(alice, '111111111');
    expect(log.rename(bob.id, id, 'Not mine')).toBe(false);
    expect(log.rename(alice.id, id, '  Mrs Smith - printer  ')).toBe(true);
    expect(log.forUser(alice.id)[0]?.label).toBe('Mrs Smith - printer');

    // An empty label goes back to the computer's name.
    log.rename(alice.id, id, '');
    expect(log.forUser(alice.id)[0]?.label).toBeNull();
  });

  it("names the device: all the technician's sessions with it, and the next ones", () => {
    const first = log.start(alice, '111111111');
    log.start(alice, '222222222');
    log.start(bob, '111111111');
    time += 1000;
    log.start(alice, '111111111');

    expect(log.rename(alice.id, first, 'Mrs Smith')).toBe(true);
    const labels = (user: User): (string | null)[] =>
      log.forUser(user.id).map((entry) => entry.label);
    expect(labels(alice)).toEqual(['Mrs Smith', null, 'Mrs Smith']);
    expect(labels(bob)).toEqual([null]);

    time += 1000;
    log.start(alice, '111111111');
    log.start(bob, '111111111');
    expect(log.forUser(alice.id)[0]?.label).toBe('Mrs Smith');
    expect(log.forUser(bob.id)[0]?.label).toBeNull();

    log.rename(alice.id, first, '');
    expect(labels(alice)).toEqual([null, null, null, null]);
  });

  it('deletes the sessions older than the retention period', () => {
    log.start(alice, '111111111');
    time += 400 * DAY_MS;
    log.start(alice, '222222222');

    expect(log.purge(365)).toBe(1);
    expect(log.forUser(alice.id).map((entry) => entry.hostId)).toEqual(['222222222']);
  });
});

describe('retentionDaysFromEnv', () => {
  it('reads a positive whole number of days, or keeps one year', () => {
    expect(retentionDaysFromEnv({ SESSION_LOG_RETENTION_DAYS: '90' })).toBe(90);
    expect(retentionDaysFromEnv({})).toBe(DEFAULT_RETENTION_DAYS);
    expect(retentionDaysFromEnv({ SESSION_LOG_RETENTION_DAYS: '-3' })).toBe(365);
    expect(retentionDaysFromEnv({ SESSION_LOG_RETENTION_DAYS: 'forever' })).toBe(365);
  });
});
