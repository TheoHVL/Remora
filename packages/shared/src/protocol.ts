import { z } from 'zod';
import { isValidDeviceId } from './device-id.js';

/**
 * Signaling protocol between the desktop apps and the server.
 * Every message is a JSON object with a `type` field.
 */

const deviceIdSchema = z.string().refine(isValidDeviceId, 'Invalid device ID');

/** WebRTC data relayed as-is between the two peers: a session description or an ICE candidate. */
const signalDataSchema = z.union([
  z.object({
    sdp: z.object({
      type: z.enum(['offer', 'answer']),
      sdp: z.string().max(100_000),
    }),
  }),
  z.object({
    candidate: z.object({
      candidate: z.string().max(1_000),
      sdpMid: z.string().max(100).nullish(),
      sdpMLineIndex: z.number().int().nonnegative().nullish(),
      usernameFragment: z.string().max(100).nullish(),
    }),
  }),
]);

/**
 * STUN/TURN server given by the signaling server for one session.
 * TURN credentials are temporary: they are never stored in the app.
 */
const iceServerSchema = z.object({
  urls: z.array(z.string().max(200)).min(1).max(4),
  username: z.string().max(100).optional(),
  credential: z.string().max(200).optional(),
});

/** Optional so that a server without STUN/TURN (local network, tests) stays compatible. */
const iceServersSchema = z.array(iceServerSchema).max(4).optional();

/** Most entries a technician's history holds (the most recent ones). */
export const MAX_HISTORY_ENTRIES = 50;

/**
 * A computer's name, or the label a technician gives to a session ("Mrs Smith - printer").
 * Plain text, shown with textContent: never interpreted as HTML.
 */
const nameSchema = z.string().trim().max(64);

/** One session of the logged-in technician, as kept by the server. */
const historyEntrySchema = z.object({
  id: z.number().int().positive(),
  hostId: deviceIdSchema,
  /** Name of the computer, sent by it only after its user accepted. `null`: not sent. */
  hostName: z.string().max(64).nullable(),
  /** Label chosen by the technician, shown instead of the computer's name. */
  label: z.string().max(64).nullable(),
  /** Unix time in milliseconds. */
  startedAt: z.number(),
  /** `null` while the session is running (or if the server stopped during it). */
  endedAt: z.number().nullable(),
});

/** Why a connection request was refused. Codes, not sentences, so the UI can translate them. */
export const rejectReasonSchema = z.enum([
  'unknown-device', // no host with this ID is online
  'wrong-password',
  'busy', // the host is already in a session
  'declined', // the host user clicked "Decline"
  'timeout', // the host user did not answer in time
  'rate-limited', // too many attempts
  'host-disconnected',
  'login-required', // the viewer must be logged in with a technician account
]);

/** Why a technician could not log in. */
export const loginFailureSchema = z.enum([
  'invalid', // wrong username or password (never said which: it would help an attacker)
  'rate-limited', // too many failed attempts on this account, try again later
  'expired', // the saved token is no longer valid: log in again with the password
  'unavailable', // this server has no technician accounts
]);

// ---------- App -> server ----------

export const clientMessageSchema = z.discriminatedUnion('type', [
  /**
   * Ask for a public ID so that this device can be reached. With `deviceKey` (a secret made
   * by the app on its first launch), the server gives back the same ID every time; without
   * it, a temporary ID valid for this connection only.
   */
  z.object({
    type: z.literal('register-host'),
    deviceKey: z
      .string()
      .regex(/^[A-Za-z0-9_-]{43}$/, 'Not a device key')
      .optional(),
  }),
  /** Viewer asks to control the device `targetId`. */
  z.object({
    type: z.literal('connect-request'),
    targetId: deviceIdSchema,
    password: z.string().min(1).max(64),
    /**
     * Only used by a server without technician accounts (tests). Otherwise the host is shown
     * the name of the viewer's verified account, whatever is sent here.
     */
    viewerName: z.string().trim().min(1).max(64).optional(),
  }),
  /** Host answers a pending connection request. */
  z.object({
    type: z.literal('connect-response'),
    accepted: z.boolean(),
    reason: rejectReasonSchema.optional(),
    /** The computer's name, only sent with `accepted: true`: the user has agreed by then. */
    hostName: nameSchema.optional(),
  }),
  /** Viewer gives up on its pending request. */
  z.object({ type: z.literal('cancel-request') }),
  /** WebRTC data for the other peer of the session. */
  z.object({ type: z.literal('signal'), data: signalDataSchema }),
  /** Either peer ends the session. */
  z.object({ type: z.literal('end-session') }),
  /** Liveness check: the server answers with `pong`. */
  z.object({ type: z.literal('ping') }),
  /** Technician logs in with their account. */
  z.object({
    type: z.literal('login'),
    username: z.string().min(1).max(64),
    password: z.string().min(1).max(200),
  }),
  /** Technician logs in again with the token received at the last login (after a reconnect). */
  z.object({ type: z.literal('authenticate'), token: z.string().min(1).max(100) }),
  /** The token can no longer be used. */
  z.object({ type: z.literal('logout') }),
  /** Technician asks for their own recent sessions: the server answers with `history`. */
  z.object({ type: z.literal('get-history') }),
  /** Technician names one of their sessions. An empty label goes back to the computer's name. */
  z.object({
    type: z.literal('rename-session'),
    id: z.number().int().positive(),
    label: nameSchema,
  }),
]);

// ---------- Server -> app ----------

export const serverMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('registered'), id: deviceIdSchema }),
  /** Sent to the host: someone wants to take control. The host checks the password itself. */
  z.object({
    type: z.literal('connect-request'),
    password: z.string(),
    viewerName: z.string(),
    iceServers: iceServersSchema,
  }),
  z.object({ type: z.literal('request-cancelled') }),
  z.object({
    type: z.literal('accepted'),
    iceServers: iceServersSchema,
    /** The host computer's name, if it sent one. */
    hostName: z.string().max(64).optional(),
  }),
  z.object({ type: z.literal('rejected'), reason: rejectReasonSchema }),
  z.object({ type: z.literal('signal'), data: signalDataSchema }),
  z.object({ type: z.literal('session-ended') }),
  z.object({ type: z.literal('pong') }),
  /** Answer to `login` (with a new token to save) or to `authenticate` (without). */
  z.object({
    type: z.literal('logged-in'),
    username: z.string().max(64),
    displayName: z.string().max(64),
    token: z.string().max(100).optional(),
    /** Unix time in milliseconds. */
    expiresAt: z.number().optional(),
  }),
  z.object({ type: z.literal('login-failed'), reason: loginFailureSchema }),
  /** The technician's own sessions, most recent first. Also sent after a change. */
  z.object({
    type: z.literal('history'),
    entries: z.array(historyEntrySchema).max(MAX_HISTORY_ENTRIES),
  }),
]);

export type SignalData = z.infer<typeof signalDataSchema>;
export type HistoryEntry = z.infer<typeof historyEntrySchema>;
export type IceServer = z.infer<typeof iceServerSchema>;
export type RejectReason = z.infer<typeof rejectReasonSchema>;
export type LoginFailure = z.infer<typeof loginFailureSchema>;
export type ClientMessage = z.infer<typeof clientMessageSchema>;
export type ServerMessage = z.infer<typeof serverMessageSchema>;

/** Parses a raw WebSocket message. Returns `null` if it is not valid JSON or not a known message. */
function parseWith<T>(schema: z.ZodType<T>, raw: string): T | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = schema.safeParse(json);
  return result.success ? result.data : null;
}

export function parseClientMessage(raw: string): ClientMessage | null {
  return parseWith(clientMessageSchema, raw);
}

export function parseServerMessage(raw: string): ServerMessage | null {
  return parseWith(serverMessageSchema, raw);
}
