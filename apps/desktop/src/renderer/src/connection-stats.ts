/** What the viewer's diagnostic panel shows. `null` = not available yet. */
export interface ConnectionStats {
  /** Video frames per second actually displayed. */
  fps: number | null;
  width: number | null;
  height: number | null;
  /** Network round trip between the two computers, in milliseconds. */
  rttMs: number | null;
  /** Delay added by the video buffer before display, in milliseconds. */
  bufferMs: number | null;
  packetsLost: number | null;
  /** "direct" on the same network, "relay" through a TURN server (phase 2). */
  route: 'direct' | 'relay' | null;
  /** Video codec in use, e.g. "H264" or "VP8". */
  codec: string | null;
  /** Host side, sent over the data channel: see {@link EncoderStats}. */
  encoder?: EncoderStats | null;
}

/** How the host's video encoder is doing. Only the host can measure it. */
export interface EncoderStats {
  /** Encoder in use, e.g. "libvpx" (software) or "MediaFoundationVideoEncodeAccelerator". */
  encoder: string | null;
  /** What currently lowers the quality: the processor, the network, or nothing. */
  limitation: 'none' | 'cpu' | 'bandwidth' | 'other' | null;
  /** Images per second delivered by the screen capture, before encoding. */
  captureFps: number | null;
}

/** One entry of a WebRTC statistics report. */
export type StatEntry = Record<string, unknown> & { type: string; id: string };

const num = (value: unknown): number | null => (typeof value === 'number' ? value : null);

/** Extracts the useful figures from a WebRTC statistics report. */
export function summarizeStats(report: Iterable<StatEntry>): ConnectionStats {
  const stats = [...report];
  const byId = new Map(stats.map((stat) => [stat.id, stat]));

  const video = stats.find((stat) => stat.type === 'inbound-rtp' && stat.kind === 'video');
  const pair = stats.find(
    (stat) =>
      stat.type === 'candidate-pair' && stat.state === 'succeeded' && stat.nominated === true,
  );
  const local = pair ? byId.get(String(pair.localCandidateId)) : undefined;
  const codec = video ? byId.get(String(video.codecId)) : undefined;
  const mimeType = typeof codec?.mimeType === 'string' ? codec.mimeType : null;

  const delay = num(video?.jitterBufferDelay);
  const emitted = num(video?.jitterBufferEmittedCount);
  const rtt = num(pair?.currentRoundTripTime);

  return {
    fps: num(video?.framesPerSecond),
    width: num(video?.frameWidth),
    height: num(video?.frameHeight),
    rttMs: rtt === null ? null : Math.round(rtt * 1000),
    bufferMs: delay !== null && emitted ? Math.round((delay / emitted) * 1000) : null,
    packetsLost: num(video?.packetsLost),
    route: local ? (local.candidateType === 'relay' ? 'relay' : 'direct') : null,
    codec: mimeType ? mimeType.replace(/^video\//, '') : null,
  };
}

/** Host side: extracts the encoder figures from the WebRTC statistics report. */
export function summarizeEncoderStats(report: Iterable<StatEntry>): EncoderStats {
  const stats = [...report];
  const video = stats.find((stat) => stat.type === 'outbound-rtp' && stat.kind === 'video');
  const source = stats.find((stat) => stat.type === 'media-source' && stat.kind === 'video');
  const captureFps = num(source?.framesPerSecond);
  const encoder = video?.encoderImplementation;
  const reason = video?.qualityLimitationReason;
  return {
    // Bounded: the value travels to the viewer, whose schema accepts 100 characters at most.
    encoder: typeof encoder === 'string' && encoder ? encoder.slice(0, 100) : null,
    limitation:
      reason === 'none' || reason === 'cpu' || reason === 'bandwidth' || reason === 'other'
        ? reason
        : null,
    captureFps: captureFps === null ? null : Math.round(captureFps),
  };
}

/** One line of text for the diagnostic panel. */
export function formatStats(stats: ConnectionStats): string {
  const value = (number: number | null, unit = '') => (number === null ? '?' : `${number}${unit}`);
  return [
    `${value(stats.width)}×${value(stats.height)}`,
    `${value(stats.fps === null ? null : Math.round(stats.fps))} fps`,
    `RTT ${value(stats.rttMs, ' ms')}`,
    `buffer ${value(stats.bufferMs, ' ms')}`,
    `lost ${value(stats.packetsLost)}`,
    stats.route ?? '?',
    stats.codec ?? '?',
    ...(stats.encoder
      ? [
          `capture ${value(stats.encoder.captureFps)} fps`,
          `encoder ${stats.encoder.encoder ?? '?'}`,
          `limit ${stats.encoder.limitation ?? '?'}`,
        ]
      : []),
  ].join(' · ');
}
