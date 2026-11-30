import { describe, expect, it } from 'vitest';
import { buildConnectRequest, decideConnectRequest } from './connect-request.js';

describe('decideConnectRequest', () => {
  it('asks the user when the password is right', () => {
    expect(
      decideConnectRequest({
        busy: false,
        expectedPassword: 'k7m2xq9a',
        receivedPassword: 'k7m2xq9a',
      }),
    ).toBe('ask-user');
  });

  it('refuses a wrong password without asking the user', () => {
    expect(
      decideConnectRequest({
        busy: false,
        expectedPassword: 'k7m2xq9a',
        receivedPassword: 'guess',
      }),
    ).toBe('wrong-password');
  });

  it('refuses any request while busy, even with the right password', () => {
    expect(
      decideConnectRequest({
        busy: true,
        expectedPassword: 'k7m2xq9a',
        receivedPassword: 'k7m2xq9a',
      }),
    ).toBe('busy');
  });
});

describe('buildConnectRequest', () => {
  const form = { targetId: '123 456 789', password: 'k7m2xq9a', viewerName: '  IT support ' };

  it('normalizes the ID and trims the name', () => {
    expect(buildConnectRequest(form)).toEqual({
      ok: true,
      message: {
        type: 'connect-request',
        targetId: '123456789',
        password: 'k7m2xq9a',
        viewerName: 'IT support',
      },
    });
  });

  it('rejects an invalid ID', () => {
    expect(buildConnectRequest({ ...form, targetId: '12 34' })).toEqual({
      ok: false,
      error: 'invalid-id',
    });
  });

  it('rejects an empty password', () => {
    expect(buildConnectRequest({ ...form, password: '' })).toEqual({
      ok: false,
      error: 'missing-password',
    });
  });

  it('rejects a name made only of spaces', () => {
    expect(buildConnectRequest({ ...form, viewerName: '   ' })).toEqual({
      ok: false,
      error: 'missing-name',
    });
  });
});
