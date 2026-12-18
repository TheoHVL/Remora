import { encodeFileChunk, FILE_CHUNK_SIZE } from '@remora/shared';

/**
 * Data waiting to leave, above which sending pauses. Without this limit, the whole file would
 * be queued in memory at once, and a full queue closes the channel.
 */
export const HIGH_WATER_MARK = 4 * 1024 * 1024;
/** Sending starts again once the waiting data is below this. */
export const LOW_WATER_MARK = 1024 * 1024;
/** Read from the disk this much at a time, then cut into chunks. */
const READ_BLOCK_SIZE = 16 * FILE_CHUNK_SIZE;

/** What the sender needs from a WebRTC data channel (a fake one in the tests). */
export interface ChunkChannel {
  readonly readyState: RTCDataChannelState;
  readonly bufferedAmount: number;
  bufferedAmountLowThreshold: number;
  send(data: ArrayBuffer): void;
  addEventListener(type: 'bufferedamountlow' | 'close', listener: () => void): void;
  removeEventListener(type: 'bufferedamountlow' | 'close', listener: () => void): void;
}

/**
 * Sends a file on the channel, chunk by chunk, pausing whenever too much data is waiting
 * (`bufferedAmount`). `onProgress` gets the bytes that have really left this computer.
 * Rejects if the transfer is cancelled (`signal`) or the channel closes.
 */
export async function sendFile(
  file: Blob,
  id: number,
  channel: ChunkChannel,
  signal: AbortSignal,
  onProgress: (sent: number) => void,
): Promise<void> {
  channel.bufferedAmountLowThreshold = LOW_WATER_MARK;
  for (let offset = 0; offset < file.size;) {
    const block = new Uint8Array(await file.slice(offset, offset + READ_BLOCK_SIZE).arrayBuffer());
    if (block.byteLength === 0) throw new Error('The file changed while it was being sent');
    for (let start = 0; start < block.byteLength; start += FILE_CHUNK_SIZE) {
      signal.throwIfAborted();
      if (channel.readyState !== 'open') throw new Error('The files channel is closed');
      if (channel.bufferedAmount > HIGH_WATER_MARK) await bufferDrained(channel, signal);
      channel.send(encodeFileChunk(id, block.subarray(start, start + FILE_CHUNK_SIZE)));
    }
    offset += block.byteLength;
    onProgress(Math.max(0, offset - channel.bufferedAmount));
  }
}

/** Resolves when the waiting data is low again; rejects if cancelled or closed meanwhile. */
function bufferDrained(channel: ChunkChannel, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const done = (error?: Error) => {
      channel.removeEventListener('bufferedamountlow', onLow);
      channel.removeEventListener('close', onClose);
      signal.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve();
    };
    const onLow = () => {
      done();
    };
    const onClose = () => {
      done(new Error('The files channel is closed'));
    };
    const onAbort = () => {
      done(new Error('Cancelled'));
    };
    channel.addEventListener('bufferedamountlow', onLow);
    channel.addEventListener('close', onClose);
    signal.addEventListener('abort', onAbort);
  });
}
