import { z } from 'zod';

/**
 * File transfer during a session, in both directions (technician <-> person helped). The file
 * goes directly from one computer to the other (WebRTC, encrypted), never through the server.
 * The same messages are used in both directions: the sender offers, the receiver answers.
 *
 * - The control messages (offer, answer, end) go on the JSON data channel, with the rest.
 * - The file itself goes on a second, binary data channel, in chunks (see encodeFileChunk).
 */

/** Largest file accepted: 2 GiB, plenty for drivers, installers and logs. */
export const MAX_FILE_SIZE = 2 * 1024 ** 3;

/** Longest file name accepted, in characters (the usual limit of file systems). */
export const MAX_FILE_NAME_LENGTH = 255;

/**
 * Bytes of file per chunk. Small enough for every WebRTC implementation (whose messages can
 * be limited to 64 KiB), big enough not to waste time on each chunk's overhead.
 */
export const FILE_CHUNK_SIZE = 32 * 1024;

/** Bytes before the file's data in each chunk: the transfer's number. */
const CHUNK_HEADER_SIZE = 4;

/** Number of a transfer, chosen by the sender: chunks of a cancelled transfer can be told apart. */
const transferId = z
  .number()
  .int()
  .min(1)
  .max(2 ** 31);

// ---------- Sender -> receiver ----------

export const fileOfferSchema = z.object({
  type: z.literal('file-offer'),
  id: transferId,
  /** Shown to the receiver, then cleaned up again before being used on the disk. */
  name: z.string().min(1).max(MAX_FILE_NAME_LENGTH),
  size: z.number().int().min(1).max(MAX_FILE_SIZE),
});

/** The sender stops sending (or no longer wants an answer). */
export const fileCancelSchema = z.object({ type: z.literal('file-cancel'), id: transferId });

// ---------- Receiver -> sender ----------

/**
 * Sent by both apps when the data channel opens: this app can receive files. Older apps
 * don't send it, and the other side's "Send a file" button then stays hidden.
 */
export const fileTransferReadySchema = z.object({
  type: z.literal('file-transfer-ready'),
  maxSize: z.number().int().min(1).max(MAX_FILE_SIZE),
});

/** Why a file was not accepted. */
export const fileDeclineReasonSchema = z.enum(['declined', 'busy', 'timeout', 'failed']);

export const fileAnswerSchema = z.object({
  type: z.literal('file-answer'),
  id: transferId,
  accepted: z.boolean(),
  reason: fileDeclineReasonSchema.optional(),
});

/** How the transfer ended, on the receiving side. */
export const fileEndSchema = z.object({
  type: z.literal('file-end'),
  id: transferId,
  result: z.enum(['saved', 'cancelled', 'failed']),
});

/** Every file message, in either direction. */
export const fileMessageSchema = z.discriminatedUnion('type', [
  fileTransferReadySchema,
  fileOfferSchema,
  fileCancelSchema,
  fileAnswerSchema,
  fileEndSchema,
]);

export type FileMessage = z.infer<typeof fileMessageSchema>;
export type FileDeclineReason = z.infer<typeof fileDeclineReasonSchema>;
export type FileEndResult = z.infer<typeof fileEndSchema>['result'];

/** One chunk of the file: the transfer's number (4 bytes, big-endian), then the data. */
export function encodeFileChunk(id: number, data: Uint8Array): ArrayBuffer {
  const chunk = new Uint8Array(CHUNK_HEADER_SIZE + data.byteLength);
  new DataView(chunk.buffer).setUint32(0, id);
  chunk.set(data, CHUNK_HEADER_SIZE);
  return chunk.buffer;
}

/** Reads a chunk received on the binary channel. Returns `null` if it is not one. */
export function decodeFileChunk(raw: unknown): { id: number; data: Uint8Array } | null {
  if (!(raw instanceof ArrayBuffer)) return null;
  if (raw.byteLength <= CHUNK_HEADER_SIZE || raw.byteLength > CHUNK_HEADER_SIZE + FILE_CHUNK_SIZE) {
    return null;
  }
  return {
    id: new DataView(raw).getUint32(0),
    data: new Uint8Array(raw, CHUNK_HEADER_SIZE),
  };
}
