import { describe, expect, it } from 'vitest';
import {
  addVisit,
  finishVisit,
  MAX_VISITS,
  parseVisits,
  VISIT_RETENTION_DAYS,
  type HostVisit,
} from './host-history.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = 2_000 * DAY_MS;

describe('host history', () => {
  it('records a visit, then its end', () => {
    let visits = addVisit([], 'Alice Martin', NOW);
    expect(visits).toEqual([{ technician: 'Alice Martin', startedAt: NOW, endedAt: null }]);
    visits = finishVisit(visits, NOW, NOW + 60_000);
    expect(visits[0]?.endedAt).toBe(NOW + 60_000);
  });

  it(`keeps at most ${String(MAX_VISITS)} visits, newest first`, () => {
    let visits: HostVisit[] = [];
    for (let i = 0; i < MAX_VISITS + 5; i += 1) visits = addVisit(visits, 'Alice', NOW + i);
    expect(visits).toHaveLength(MAX_VISITS);
    expect(visits[0]?.startedAt).toBe(NOW + MAX_VISITS + 4);
  });

  it('forgets the visits older than the retention period', () => {
    const old = { technician: 'Bob', startedAt: NOW - (VISIT_RETENTION_DAYS + 1) * DAY_MS };
    const saved = JSON.stringify([{ ...old, endedAt: old.startedAt + 1 }]);
    expect(parseVisits(saved, NOW)).toEqual([]);
  });

  it('drops anything broken instead of showing it', () => {
    expect(parseVisits('not json', NOW)).toEqual([]);
    expect(parseVisits('{"a":1}', NOW)).toEqual([]);
    const saved = JSON.stringify([
      { technician: 'Alice', startedAt: NOW, endedAt: null, extra: '<b>' },
      { technician: '', startedAt: NOW, endedAt: null },
      { technician: 'Eve', startedAt: NOW, endedAt: NOW - 1 },
    ]);
    expect(parseVisits(saved, NOW)).toEqual([
      { technician: 'Alice', startedAt: NOW, endedAt: null },
    ]);
  });
});
