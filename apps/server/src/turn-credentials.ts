import { createHmac } from 'node:crypto';
import type { IceServer } from '@remora/shared';

/** STUN/TURN settings of the server. Without them, the apps only try direct connections. */
export interface TurnConfig {
  /** Secret shared with coturn (`static-auth-secret`). Never sent to the apps. */
  secret: string;
  /** Public name or address of the coturn server. */
  host: string;
  port?: number;
  /** Lifetime of the credentials. A relayed session cannot last longer. */
  ttlSeconds?: number;
}

const DEFAULT_PORT = 3478;
const DEFAULT_TTL_SECONDS = 12 * 60 * 60;

/**
 * Builds the STUN/TURN servers given to the two apps of a session.
 *
 * Temporary TURN credentials ("TURN REST API", understood by coturn's `use-auth-secret`):
 * - username = expiry date (Unix time in seconds) + ":remora"
 * - password = base64(HMAC-SHA1(secret, username))
 * coturn recomputes the HMAC with the same secret: no password list is stored anywhere,
 * and the credentials stop working by themselves once expired.
 */
export function createIceServers(config: TurnConfig | null, now = Date.now()): IceServer[] {
  if (!config) return [];
  const address = `${config.host}:${config.port ?? DEFAULT_PORT}`;
  const expiry = Math.floor(now / 1000) + (config.ttlSeconds ?? DEFAULT_TTL_SECONDS);
  const username = `${expiry}:remora`;
  const credential = createHmac('sha1', config.secret).update(username).digest('base64');

  return [
    { urls: [`stun:${address}`] },
    {
      urls: [`turn:${address}?transport=udp`, `turn:${address}?transport=tcp`],
      username,
      credential,
    },
  ];
}

/** Reads the TURN settings from the environment. Returns `null` if TURN is not configured. */
export function turnConfigFromEnv(env: NodeJS.ProcessEnv): TurnConfig | null {
  const secret = env.TURN_SECRET?.trim() ?? '';
  const host = env.TURN_HOST?.trim() ?? '';
  if (secret === '' && host === '') return null;
  if (secret === '' || host === '') {
    throw new Error('TURN_SECRET and TURN_HOST must be set together');
  }
  return { secret, host };
}
