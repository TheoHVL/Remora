import { describe, expect, it } from 'vitest';
import { parseClientMessage, parseServerMessage } from './protocol.js';

const json = (value: unknown) => JSON.stringify(value);

describe('parseClientMessage', () => {
  it('accepts a valid connection request', () => {
    const message = parseClientMessage(
      json({ type: 'connect-request', targetId: '123456789', password: 'abc', viewerName: 'IT' }),
    );
    expect(message).toEqual({
      type: 'connect-request',
      targetId: '123456789',
      password: 'abc',
      viewerName: 'IT',
    });
  });

  it('accepts an ICE candidate signal', () => {
    const message = parseClientMessage(
      json({ type: 'signal', data: { candidate: { candidate: 'candidate:1 1 udp ...' } } }),
    );
    expect(message?.type).toBe('signal');
  });

  it('rejects invalid JSON', () => {
    expect(parseClientMessage('{not json')).toBeNull();
  });

  it('rejects unknown message types', () => {
    expect(parseClientMessage(json({ type: 'hack-the-server' }))).toBeNull();
  });

  it('rejects a request with an invalid target ID', () => {
    expect(
      parseClientMessage(
        json({ type: 'connect-request', targetId: '12', password: 'abc', viewerName: 'IT' }),
      ),
    ).toBeNull();
  });

  it('rejects oversized fields', () => {
    expect(
      parseClientMessage(
        json({
          type: 'connect-request',
          targetId: '123456789',
          password: 'x'.repeat(65),
          viewerName: 'IT',
        }),
      ),
    ).toBeNull();
  });

  it('trims the viewer name and rejects a blank one', () => {
    const base = { type: 'connect-request', targetId: '123456789', password: 'abc' };
    expect(parseClientMessage(json({ ...base, viewerName: '  IT  ' }))).toMatchObject({
      viewerName: 'IT',
    });
    expect(parseClientMessage(json({ ...base, viewerName: '   ' }))).toBeNull();
  });
  it('accepts a 256-bit device key, and nothing else in its place', () => {
    const deviceKey = 'a'.repeat(43);
    expect(parseClientMessage(json({ type: 'register-host', deviceKey }))).toEqual({
      type: 'register-host',
      deviceKey,
    });
    expect(parseClientMessage(json({ type: 'register-host', deviceKey: 'short' }))).toBeNull();
    expect(parseClientMessage(json({ type: 'register-host' }))).toEqual({
      type: 'register-host',
    });
  });

  it('trims a computer name and refuses a too long one', () => {
    const base = { type: 'connect-response', accepted: true };
    expect(parseClientMessage(json({ ...base, hostName: ' PC-ACCUEIL ' }))).toMatchObject({
      hostName: 'PC-ACCUEIL',
    });
    expect(parseClientMessage(json({ ...base, hostName: 'x'.repeat(65) }))).toBeNull();
  });

  it('accepts renaming a session, and an empty label to clear it', () => {
    expect(parseClientMessage(json({ type: 'rename-session', id: 3, label: '' }))).toEqual({
      type: 'rename-session',
      id: 3,
      label: '',
    });
    expect(parseClientMessage(json({ type: 'rename-session', id: -1, label: 'x' }))).toBeNull();
  });
});

describe('parseServerMessage', () => {
  it('accepts a rejection with a known reason code', () => {
    expect(parseServerMessage(json({ type: 'rejected', reason: 'busy' }))).toEqual({
      type: 'rejected',
      reason: 'busy',
    });
  });

  it('accepts a history and refuses one with an invalid device ID', () => {
    const entry = {
      id: 1,
      hostId: '123456789',
      hostName: 'PC-ACCUEIL',
      label: null,
      startedAt: 1,
      endedAt: null,
    };
    expect(parseServerMessage(json({ type: 'history', entries: [entry] }))).toEqual({
      type: 'history',
      entries: [entry],
    });
    expect(
      parseServerMessage(json({ type: 'history', entries: [{ ...entry, hostId: '12' }] })),
    ).toBeNull();
  });

  it('rejects an unknown reason code', () => {
    expect(parseServerMessage(json({ type: 'rejected', reason: 'because' }))).toBeNull();
  });
});
