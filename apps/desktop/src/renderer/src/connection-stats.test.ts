import { describe, expect, it } from 'vitest';
import { formatStats, summarizeEncoderStats, summarizeStats } from './connection-stats.js';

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

describe('summarizeEncoderStats', () => {
  it('extracts the encoder and what limits it', () => {
    const outbound = {
      type: 'outbound-rtp',
      id: 'out',
      kind: 'video',
      encoderImplementation: 'libvpx',
      qualityLimitationReason: 'cpu',
    };
    expect(summarizeEncoderStats([outbound])).toEqual({ encoder: 'libvpx', limitation: 'cpu' });
  });

  it('returns unknown values before the video is sent', () => {
    expect(summarizeEncoderStats([])).toEqual({ encoder: null, limitation: null });
  });
});

describe('formatStats', () => {
  it('adds the host encoder figures when known', () => {
    const stats = {
      ...summarizeStats(report),
      encoder: { encoder: 'libvpx', limitation: 'cpu' as const },
    };
    expect(formatStats(stats)).toBe(
      '1920×1080 · 24 fps · RTT 12 ms · buffer 50 ms · lost 2 · direct · H264 · encoder libvpx · limit cpu',
    );
  });
});
