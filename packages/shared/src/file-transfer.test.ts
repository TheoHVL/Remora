import { describe, expect, it } from 'vitest';
import {
  decodeFileChunk,
  encodeFileChunk,
  FILE_CHUNK_SIZE,
  MAX_FILE_NAME_LENGTH,
  MAX_FILE_SIZE,
} from './file-transfer.js';
import { parseHostEvent, parseViewerMessage } from './input.js';

const json = (value: unknown) => JSON.stringify(value);

describe('file chunks', () => {
  it('give back the transfer number and the data', () => {
    const data = new Uint8Array([1, 2, 3, 255]);
    const chunk = decodeFileChunk(encodeFileChunk(70_000, data));
    expect(chunk?.id).toBe(70_000);
    expect([...(chunk?.data ?? [])]).toEqual([1, 2, 3, 255]);
  });

  it('reject what is not a chunk: text, empty or oversized data', () => {
    expect(decodeFileChunk('hello')).toBeNull();
    expect(decodeFileChunk(encodeFileChunk(1, new Uint8Array(0)))).toBeNull();
    expect(decodeFileChunk(encodeFileChunk(1, new Uint8Array(FILE_CHUNK_SIZE)))).not.toBeNull();
    expect(decodeFileChunk(encodeFileChunk(1, new Uint8Array(FILE_CHUNK_SIZE + 1)))).toBeNull();
  });
});

describe('file messages', () => {
  const offer = { type: 'file-offer', id: 1, name: 'driver.exe', size: 12_000_000 };

  it('accept an offer up to the maximum size, and nothing bigger or empty', () => {
    expect(parseViewerMessage(json(offer))?.type).toBe('file-offer');
    expect(parseViewerMessage(json({ ...offer, size: MAX_FILE_SIZE }))).not.toBeNull();
    expect(parseViewerMessage(json({ ...offer, size: MAX_FILE_SIZE + 1 }))).toBeNull();
    expect(parseViewerMessage(json({ ...offer, size: 0 }))).toBeNull();
  });

  it('reject an empty or oversized file name', () => {
    expect(parseViewerMessage(json({ ...offer, name: '' }))).toBeNull();
    const long = 'a'.repeat(MAX_FILE_NAME_LENGTH + 1);
    expect(parseViewerMessage(json({ ...offer, name: long }))).toBeNull();
  });

  it('are accepted in both directions (technician <-> person helped)', () => {
    const messages = [
      offer,
      { type: 'file-cancel', id: 1 },
      { type: 'file-transfer-ready', maxSize: MAX_FILE_SIZE },
      { type: 'file-answer', id: 1, accepted: true },
      { type: 'file-end', id: 1, result: 'saved' },
    ];
    for (const message of messages) {
      expect(parseViewerMessage(json(message))?.type).toBe(message.type);
      expect(parseHostEvent(json(message))?.type).toBe(message.type);
    }
  });

  it("accept the host's answers and only the known end results", () => {
    expect(
      parseHostEvent(json({ type: 'file-answer', id: 1, accepted: false, reason: 'busy' })),
    ).not.toBeNull();
    expect(parseHostEvent(json({ type: 'file-end', id: 1, result: 'saved' }))).not.toBeNull();
    expect(parseHostEvent(json({ type: 'file-end', id: 1, result: 'opened' }))).toBeNull();
  });
});
