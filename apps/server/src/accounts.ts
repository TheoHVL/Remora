import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { hash, verify } from '@node-rs/argon2';

/** How long a technician stays logged in without typing the password again. */
export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * Failed logins allowed per account in the window below (brute-force protection). Lenient for
 * a technician who mistypes: with passwords of 12 characters or more, about 3,000 guesses a
 * day are far too few to find one.
 */
const MAX_FAILED_LOGINS = 10;
const FAILED_LOGIN_WINDOW_MS = 5 * 60 * 1000;

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/i;
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;
export const MAX_DISPLAY_NAME_LENGTH = 64;

/** A technician account, as the rest of the server sees it (never the password hash). */
export interface User {
  id: number;
  username: string;
  /** Shown to the person being helped: it comes from the account, not typed at each session. */
  displayName: string;
}

export type LoginResult =
  | { ok: true; user: User; token: string; expiresAt: number }
  | { ok: false; reason: 'invalid' | 'rate-limited' };

interface UserRow {
  id: number;
  username: string;
  display_name: string;
  password_hash: string;
}

const toUser = (row: UserRow): User => ({
  id: row.id,
  username: row.username,
  displayName: row.display_name,
});

/** Tokens are stored hashed. SHA-256 is enough here: a token is 256 random bits, not a password. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Technician accounts: creation, login with a password, then a token for the next connections. */
export class Accounts {
  /** Recent failed logins, per username (lower case). Kept in memory: reset on restart. */
  private readonly failedLogins = new Map<string, number[]>();
  /** Hash checked when the username doesn't exist, so that the answer takes the same time. */
  private dummyHash: Promise<string> | null = null;

  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => number = Date.now,
  ) {}

  /** Throws an Error with a readable message if a value is not acceptable. */
  async createUser(username: string, displayName: string, password: string): Promise<User> {
    const name = displayName.trim();
    if (!USERNAME_PATTERN.test(username)) {
      throw new Error('Username: 3 to 32 letters, digits, dots, dashes or underscores.');
    }
    if (name.length === 0 || name.length > MAX_DISPLAY_NAME_LENGTH) {
      throw new Error(`Display name: 1 to ${MAX_DISPLAY_NAME_LENGTH} characters.`);
    }
    if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
      throw new Error(`Password: ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters.`);
    }
    if (this.findRow(username)) throw new Error(`The user "${username}" already exists.`);

    // argon2id (the library's default) with its recommended settings: slow on purpose, so that
    // trying millions of passwords from a stolen database would take far too long.
    const passwordHash = await hash(password);
    const result = this.db
      .prepare(
        'INSERT INTO users (username, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)',
      )
      .run(username, name, passwordHash, this.now());
    return { id: Number(result.lastInsertRowid), username, displayName: name };
  }

  listUsers(): User[] {
    const rows = this.db
      .prepare('SELECT id, username, display_name, password_hash FROM users ORDER BY username')
      .all() as unknown as UserRow[];
    return rows.map(toUser);
  }

  /** Deletes the account and logs it out everywhere (its tokens are deleted with it). */
  deleteUser(username: string): boolean {
    const result = this.db.prepare('DELETE FROM users WHERE username = ?').run(username);
    return result.changes > 0;
  }

  /** Checks the password and, if right, gives a new token. */
  async login(username: string, password: string): Promise<LoginResult> {
    const key = username.toLowerCase();
    if (this.recentFailures(key) >= MAX_FAILED_LOGINS) return { ok: false, reason: 'rate-limited' };

    const row = this.findRow(username);
    this.dummyHash ??= hash(randomBytes(16).toString('hex'));
    const passwordHash = row?.password_hash ?? (await this.dummyHash);
    const valid = await verify(passwordHash, password).catch(() => false);

    if (!row || !valid) {
      // Only real accounts are counted: random usernames can't fill the server's memory.
      if (row) this.failedLogins.set(key, [...(this.failedLogins.get(key) ?? []), this.now()]);
      return { ok: false, reason: 'invalid' };
    }
    this.failedLogins.delete(key);

    const token = randomBytes(32).toString('base64url');
    const expiresAt = this.now() + TOKEN_TTL_MS;
    this.db
      .prepare('INSERT INTO auth_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(hashToken(token), row.id, expiresAt);
    this.deleteExpiredTokens();
    return { ok: true, user: toUser(row), token, expiresAt };
  }

  /** The account of a token, or `null` if it is unknown or expired. */
  authenticate(token: string): User | null {
    const row = this.db
      .prepare(
        `SELECT users.id, users.username, users.display_name, users.password_hash
         FROM auth_tokens JOIN users ON users.id = auth_tokens.user_id
         WHERE auth_tokens.token_hash = ? AND auth_tokens.expires_at > ?`,
      )
      .get(hashToken(token), this.now()) as UserRow | undefined;
    return row ? toUser(row) : null;
  }

  /** The token can no longer be used. */
  logout(token: string): void {
    this.db.prepare('DELETE FROM auth_tokens WHERE token_hash = ?').run(hashToken(token));
  }

  private findRow(username: string): UserRow | undefined {
    return this.db
      .prepare('SELECT id, username, display_name, password_hash FROM users WHERE username = ?')
      .get(username) as UserRow | undefined;
  }

  private recentFailures(key: string): number {
    const now = this.now();
    const recent = (this.failedLogins.get(key) ?? []).filter(
      (time) => now - time < FAILED_LOGIN_WINDOW_MS,
    );
    if (recent.length > 0) this.failedLogins.set(key, recent);
    else this.failedLogins.delete(key);
    return recent.length;
  }

  private deleteExpiredTokens(): void {
    this.db.prepare('DELETE FROM auth_tokens WHERE expires_at <= ?').run(this.now());
  }
}
