import { beforeEach, describe, expect, it } from 'vitest';
import { Accounts, TOKEN_TTL_MS } from './accounts.js';
import { openDatabase } from './database.js';

const PASSWORD = 'correct horse battery';
let now: number;
let accounts: Accounts;

beforeEach(async () => {
  now = 1_000_000;
  accounts = new Accounts(openDatabase(':memory:'), () => now);
  await accounts.createUser('alice', 'Alice Martin', PASSWORD);
});

describe('createUser', () => {
  it('stores a hash, never the password itself', async () => {
    const db = openDatabase(':memory:');
    await new Accounts(db).createUser('bob', 'Bob', PASSWORD);
    const row = db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    expect(row.password_hash).toMatch(/^\$argon2id\$/);
    expect(row.password_hash).not.toContain(PASSWORD);
  });

  it('refuses invalid values', async () => {
    await expect(accounts.createUser('a', 'A', PASSWORD)).rejects.toThrow('Username');
    await expect(accounts.createUser('bob smith', 'Bob', PASSWORD)).rejects.toThrow('Username');
    await expect(accounts.createUser('bob', '  ', PASSWORD)).rejects.toThrow('Display name');
    await expect(accounts.createUser('bob', 'Bob', 'short')).rejects.toThrow('Password');
  });

  it('refuses a username that already exists, whatever the case', async () => {
    await expect(accounts.createUser('ALICE', 'Alice 2', PASSWORD)).rejects.toThrow(
      'already exists',
    );
  });
});

describe('login', () => {
  it('gives a token that identifies the user', async () => {
    const result = await accounts.login('alice', PASSWORD);
    if (!result.ok) throw new Error('login failed');
    expect(result.user).toMatchObject({ username: 'alice', displayName: 'Alice Martin' });
    expect(result.expiresAt).toBe(now + TOKEN_TTL_MS);
    expect(accounts.authenticate(result.token)?.username).toBe('alice');
  });

  it('gives the same answer for a wrong password and an unknown user', async () => {
    expect(await accounts.login('alice', 'wrong password!')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await accounts.login('nobody', PASSWORD)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('blocks an account after 10 failures, even with the right password', async () => {
    for (let i = 0; i < 10; i++) await accounts.login('alice', 'wrong password!');
    expect(await accounts.login('alice', PASSWORD)).toEqual({
      ok: false,
      reason: 'rate-limited',
    });
    now += 5 * 60 * 1000; // the block only lasts 5 minutes
    expect((await accounts.login('alice', PASSWORD)).ok).toBe(true);
  });
});

describe('tokens', () => {
  async function token(): Promise<string> {
    const result = await accounts.login('alice', PASSWORD);
    if (!result.ok) throw new Error('login failed');
    return result.token;
  }

  it('rejects an unknown token', () => {
    expect(accounts.authenticate('made-up-token')).toBeNull();
  });

  it('expire', async () => {
    const saved = await token();
    now += TOKEN_TTL_MS;
    expect(accounts.authenticate(saved)).toBeNull();
  });

  it('stop working after logout', async () => {
    const saved = await token();
    accounts.logout(saved);
    expect(accounts.authenticate(saved)).toBeNull();
  });

  it('stop working when the user is deleted', async () => {
    const saved = await token();
    expect(accounts.deleteUser('alice')).toBe(true);
    expect(accounts.authenticate(saved)).toBeNull();
    expect(accounts.listUsers()).toEqual([]);
  });
});
