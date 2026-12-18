import { beforeEach, describe, expect, it } from 'vitest';
import { openDatabase } from './database.js';
import { Devices } from './devices.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_A = 'a'.repeat(43);
const KEY_B = 'b'.repeat(43);

describe('Devices', () => {
  let time: number;
  let devices: Devices;
  let next: number;
  const newId = () => String((next += 1));

  beforeEach(() => {
    time = 1_000 * DAY_MS;
    next = 100_000_000;
    devices = new Devices(openDatabase(':memory:'), () => time);
  });

  it('gives a device the same ID every time it comes back with its key', () => {
    const id = devices.idForKey(KEY_A, newId);
    expect(devices.idForKey(KEY_A, newId)).toBe(id);
    expect(devices.idForKey(KEY_B, newId)).not.toBe(id);
    expect(devices.isKnown(id)).toBe(true);
  });

  it('forgets a device not seen during the retention period', () => {
    const id = devices.idForKey(KEY_A, newId);
    time += 400 * DAY_MS;
    expect(devices.purge(365)).toBe(1);
    expect(devices.isKnown(id)).toBe(false);
    expect(devices.idForKey(KEY_A, newId)).not.toBe(id);
  });

  it('keeps a device that came back recently', () => {
    devices.idForKey(KEY_A, newId);
    time += 300 * DAY_MS;
    devices.idForKey(KEY_A, newId); // seen again
    time += 100 * DAY_MS;
    expect(devices.purge(365)).toBe(0);
  });
});
