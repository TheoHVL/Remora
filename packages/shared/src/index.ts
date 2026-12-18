/** Version of the protocol spoken between the apps and the server. */
export const PROTOCOL_VERSION = 1;

/** Public device identifier: 9 digits, e.g. "123456789". */
export type DeviceId = string;

export { formatDeviceId, isValidDeviceId, normalizeDeviceId } from './device-id.js';
export {
  clientMessageSchema,
  loginFailureSchema,
  MAX_HISTORY_ENTRIES,
  parseClientMessage,
  parseServerMessage,
  rejectReasonSchema,
  serverMessageSchema,
} from './protocol.js';
export type {
  ClientMessage,
  HistoryEntry,
  IceServer,
  LoginFailure,
  RejectReason,
  ServerMessage,
  SignalData,
} from './protocol.js';
export {
  hostEventSchema,
  inputEventSchema,
  MAX_CLIPBOARD_TEXT,
  parseHostEvent,
  parseInputEvent,
  parseViewerMessage,
  viewerMessageSchema,
} from './input.js';
export type { HostEvent, InputEvent, ViewerMessage } from './input.js';
export {
  decodeFileChunk,
  encodeFileChunk,
  FILE_CHUNK_SIZE,
  MAX_FILE_NAME_LENGTH,
  MAX_FILE_SIZE,
} from './file-transfer.js';
export type { FileDeclineReason, FileEndResult, FileMessage } from './file-transfer.js';
