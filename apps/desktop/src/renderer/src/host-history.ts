/**
 * Host side: who took control of this computer, when, and for how long. Kept on this
 * computer only (no account needed), and never longer than needed: the oldest visits are
 * dropped past MAX_VISITS or VISIT_RETENTION_DAYS (GDPR, art. 5.1.e).
 * No DOM here: these functions are pure, so they can be unit tested.
 */

export interface HostVisit {
  /** The technician's verified name, as shown in the consent dialog. */
  technician: string;
  /** Unix time in milliseconds. */
  startedAt: number;
  /** `null` while the session runs, or if the app was closed during it. */
  endedAt: number | null;
}

export const MAX_VISITS = 50;
export const VISIT_RETENTION_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

function isVisit(value: unknown): value is HostVisit {
  if (typeof value !== 'object' || value === null) return false;
  const { technician, startedAt, endedAt } = value as Record<string, unknown>;
  return (
    typeof technician === 'string' &&
    technician.length > 0 &&
    technician.length <= 64 &&
    typeof startedAt === 'number' &&
    Number.isFinite(startedAt) &&
    (endedAt === null || (typeof endedAt === 'number' && endedAt >= startedAt))
  );
}

/** Keeps the most recent visits, within the retention period. */
export function pruneVisits(visits: readonly HostVisit[], now: number): HostVisit[] {
  const oldest = now - VISIT_RETENTION_DAYS * DAY_MS;
  return visits
    .filter((visit) => visit.startedAt >= oldest)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, MAX_VISITS);
}

/** Reads the saved visits. Anything broken or unknown is dropped, never shown. */
export function parseVisits(raw: string | null, now: number): HostVisit[] {
  let data: unknown = null;
  try {
    data = raw === null ? null : JSON.parse(raw);
  } catch {
    // Corrupted: starts again with an empty history.
  }
  if (!Array.isArray(data)) return [];
  return pruneVisits(
    data.filter(isVisit).map(({ technician, startedAt, endedAt }) => ({
      technician,
      startedAt,
      endedAt,
    })),
    now,
  );
}

/** A session starts: the newest visit comes first. */
export function addVisit(
  visits: readonly HostVisit[],
  technician: string,
  now: number,
): HostVisit[] {
  return pruneVisits([{ technician, startedAt: now, endedAt: null }, ...visits], now);
}

/** The session that started at `startedAt` ends now. */
export function finishVisit(
  visits: readonly HostVisit[],
  startedAt: number,
  now: number,
): HostVisit[] {
  return visits.map((visit) =>
    visit.startedAt === startedAt && visit.endedAt === null ? { ...visit, endedAt: now } : visit,
  );
}
