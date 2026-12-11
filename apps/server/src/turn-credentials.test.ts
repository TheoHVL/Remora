import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createIceServers, turnConfigFromEnv } from './turn-credentials.js';

const config = { secret: 'test-secret', host: 'turn.example.com' };
const NOW = Date.UTC(2026, 11, 10, 12, 0, 0);

describe('createIceServers', () => {
  it('returns no server when TURN is not configured', () => {
    expect(createIceServers(null)).toEqual([]);
  });

  it('gives a STUN server and a TURN server (UDP and TCP)', () => {
    const [stun, turn] = createIceServers(config, NOW);
    expect(stun).toEqual({ urls: ['stun:turn.example.com:3478'] });
    expect(turn?.urls).toEqual([
      'turn:turn.example.com:3478?transport=udp',
      'turn:turn.example.com:3478?transport=tcp',
    ]);
  });

  it('builds credentials that expire after 12 hours', () => {
    const turn = createIceServers(config, NOW)[1];
    const expiry = NOW / 1000 + 12 * 60 * 60;
    expect(turn?.username).toBe(`${expiry}:remora`);
  });

  it('signs the username with the shared secret, like coturn does', () => {
    const turn = createIceServers(config, NOW)[1];
    const expected = createHmac('sha1', 'test-secret')
      .update(turn?.username ?? '')
      .digest('base64');
    expect(turn?.credential).toBe(expected);
  });

  it('never sends the secret itself', () => {
    expect(JSON.stringify(createIceServers(config, NOW))).not.toContain('test-secret');
  });
});

describe('turnConfigFromEnv', () => {
  it('is disabled when nothing is set', () => {
    expect(turnConfigFromEnv({})).toBeNull();
  });

  it('reads the secret and the host', () => {
    expect(turnConfigFromEnv({ TURN_SECRET: ' abc ', TURN_HOST: 'turn.example.com' })).toEqual({
      secret: 'abc',
      host: 'turn.example.com',
    });
  });

  it('refuses a half configuration', () => {
    expect(() => turnConfigFromEnv({ TURN_SECRET: 'abc' })).toThrow();
    expect(() => turnConfigFromEnv({ TURN_HOST: 'turn.example.com' })).toThrow();
  });
});
