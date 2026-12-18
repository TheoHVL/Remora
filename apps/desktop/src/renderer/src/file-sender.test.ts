import { decodeFileChunk, FILE_CHUNK_SIZE } from '@remora/shared';
import { describe, expect, it } from 'vitest';
import { HIGH_WATER_MARK, sendFile, type ChunkChannel } from './file-sender.js';

/** A channel that keeps what it was given, and "sends" it only when asked to. */
class FakeChannel implements ChunkChannel {
  readyState: RTCDataChannelState = 'open';
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  readonly sent: ArrayBuffer[] = [];
  private readonly listeners = new Map<string, Set<() => void>>();

  send(data: ArrayBuffer): void {
    this.sent.push(data);
    this.bufferedAmount += data.byteLength;
  }

  /** The network took everything that was waiting. */
  drain(): void {
    this.bufferedAmount = 0;
    for (const listener of this.listeners.get('bufferedamountlow') ?? []) listener();
  }

  addEventListener(type: string, listener: () => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
}

const bytes = (size: number) => Uint8Array.from({ length: size }, (_, i) => i % 251);

describe('sendFile', () => {
  it('sends the whole file in numbered chunks, in order', async () => {
    const channel = new FakeChannel();
    const content = bytes(FILE_CHUNK_SIZE * 2 + 10);
    const progress: number[] = [];
    await sendFile(new Blob([content]), 7, channel, new AbortController().signal, (sent) =>
      progress.push(sent),
    );

    const chunks = channel.sent.map((raw) => decodeFileChunk(raw));
    expect(chunks.map((chunk) => chunk?.id)).toEqual([7, 7, 7]);
    const received = new Uint8Array(chunks.flatMap((chunk) => [...(chunk?.data ?? [])]));
    expect(received).toEqual(content);
    expect(progress.length).toBeGreaterThan(0);
  });

  it('waits while too much data is queued, then goes on', async () => {
    const channel = new FakeChannel();
    const size = HIGH_WATER_MARK + 4 * FILE_CHUNK_SIZE;
    const sending = sendFile(
      new Blob([bytes(size)]),
      1,
      channel,
      new AbortController().signal,
      () => undefined,
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    // Paused just above the limit: not everything has been handed to the channel.
    const queued = channel.bufferedAmount;
    expect(queued).toBeGreaterThan(HIGH_WATER_MARK);
    expect(queued).toBeLessThan(size);

    channel.drain();
    await sending;
    const total = channel.sent.reduce((sum, chunk) => sum + chunk.byteLength - 4, 0);
    expect(total).toBe(size);
  });

  it('stops when cancelled, even while waiting', async () => {
    const channel = new FakeChannel();
    const controller = new AbortController();
    const sending = sendFile(
      new Blob([bytes(HIGH_WATER_MARK * 2)]),
      1,
      channel,
      controller.signal,
      () => undefined,
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    controller.abort();
    await expect(sending).rejects.toThrow();
  });
});
