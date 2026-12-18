import { z } from 'zod';
import {
  fileAnswerSchema,
  fileCancelSchema,
  fileEndSchema,
  fileOfferSchema,
  fileTransferReadySchema,
} from './file-transfer.js';

/**
 * Messages exchanged on the WebRTC data channel during a session.
 * They go directly from one peer to the other, never through the server.
 */

/** Position on the remote screen, from 0 (left/top) to 1 (right/bottom). */
const coordinate = z.number().min(0).max(1);

/**
 * Longest text shared through the clipboard (about 30 pages). Longer copies are not shared:
 * a data channel message has a size limit, and nobody needs more for a support session.
 */
export const MAX_CLIPBOARD_TEXT = 50_000;

/** Text copied on one computer, to be pasted on the other one. Sent in both directions. */
const clipboardTextSchema = z.object({
  type: z.literal('clipboard'),
  text: z.string().min(1).max(MAX_CLIPBOARD_TEXT),
});

// ---------- Viewer -> host: mouse and keyboard ----------

export const inputEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('mouse-move'), x: coordinate, y: coordinate }),
  z.object({
    type: z.literal('mouse-button'),
    button: z.enum(['left', 'middle', 'right']),
    down: z.boolean(),
    x: coordinate,
    y: coordinate,
  }),
  /** Number of wheel "notches": positive = down/right. */
  z.object({
    type: z.literal('mouse-wheel'),
    dx: z.number().int().min(-20).max(20),
    dy: z.number().int().min(-20).max(20),
  }),
  /**
   * `key` is the character or key name (KeyboardEvent.key), `code` the physical key
   * (KeyboardEvent.code), used to tell left and right modifiers apart.
   */
  z.object({
    type: z.literal('key'),
    down: z.boolean(),
    key: z.string().min(1).max(32),
    code: z.string().max(32),
  }),
]);

/**
 * Everything the viewer can send: mouse/keyboard, its clipboard, or a file. Kept apart from
 * `inputEventSchema` so that clipboard text and files can never reach the input process.
 */
export const viewerMessageSchema = z.union([
  inputEventSchema,
  clipboardTextSchema,
  fileOfferSchema,
  fileCancelSchema,
]);

// ---------- Host -> viewer: session state ----------

export const hostEventSchema = z.discriminatedUnion('type', [
  /** Whether the host currently lets the viewer control the mouse and keyboard. */
  z.object({ type: z.literal('control-mode'), allowed: z.boolean() }),
  /** Whether the host currently shares the clipboard (in both directions). */
  z.object({ type: z.literal('clipboard-mode'), allowed: z.boolean() }),
  clipboardTextSchema,
  /** How the host's video encoder is doing, shown in the viewer's diagnostic panel. */
  z.object({
    type: z.literal('encoder-stats'),
    /** Encoder in use, e.g. "libvpx" (software) or "MediaFoundationVideoEncodeAccelerator". */
    encoder: z.string().max(100).nullable(),
    /** What currently lowers the quality: the processor, the network, or nothing. */
    limitation: z.enum(['none', 'cpu', 'bandwidth', 'other']).nullable(),
    /** Images per second delivered by the screen capture, before encoding. */
    captureFps: z.number().min(0).max(1000).nullable(),
  }),
  fileTransferReadySchema,
  fileAnswerSchema,
  fileEndSchema,
]);

export type InputEvent = z.infer<typeof inputEventSchema>;
export type ViewerMessage = z.infer<typeof viewerMessageSchema>;
export type HostEvent = z.infer<typeof hostEventSchema>;

function parseJson<T>(schema: z.ZodType<T>, raw: unknown): T | null {
  if (typeof raw !== 'string') return null;
  try {
    const result = schema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/** Validates an input event received by the host. Returns `null` if invalid. */
export function parseInputEvent(raw: unknown): InputEvent | null {
  return parseJson(inputEventSchema, raw);
}

/** Validates a message received by the host (input or clipboard). Returns `null` if invalid. */
export function parseViewerMessage(raw: unknown): ViewerMessage | null {
  return parseJson(viewerMessageSchema, raw);
}

/** Validates an event received by the viewer. Returns `null` if invalid. */
export function parseHostEvent(raw: unknown): HostEvent | null {
  return parseJson(hostEventSchema, raw);
}
