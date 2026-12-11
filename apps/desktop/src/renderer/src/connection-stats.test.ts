import { describe, expect, it } from 'vitest';
import { formatStats, summarizeStats } from './connection-stats.js';

const report = [
  {
    type: 'inbound-rtp',
    id: 'in',
    kind: 'video',
    framesPerSecond: 24,
    frameWidth: 1920,
    frameHeight: 1080,
    jitterBufferDelay: 3,
    jitterBufferEmittedCount: 60,
    packetsLost: 2,
    codecId: 'codec',
  },
  { type: 'codec', id: 'codec', mimeType: 'video/H264' },
  {
    type: 'candidate-pair',
    id: 'pair',
    state: 'succeeded',
    nominated: true,
    currentRoundTripTime: 0.012,
    localCandidateId: 'local',
  },
  { type: 'local-candidate', id: 'local', candidateType: 'host' },
];

describe('summarizeStats', () => {
  it('extracts the video and network figures', () => {
    expect(summarizeStats(report)).toEqual({
      fps: 24,
      width: 1920,
      height: 1080,
      rttMs: 12,
      bufferMs: 50,
      packetsLost: 2,
      route: 'direct',
      codec: 'H264',
    });
  });

  it('detects a relayed connection', () => {
    const relayed = report.map((stat) =>
      stat.id === 'local' ? { ...stat, candidateType: 'relay' } : stat,
    );
    expect(summarizeStats(relayed).route).toBe('relay');
  });

  it('returns unknown values before the connection is established', () => {
    expect(formatStats(summarizeStats([]))).toBe('?×? · ? fps · RTT ? · buffer ? · lost ? · ? · ?');
  });
});
