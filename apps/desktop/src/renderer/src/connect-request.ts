import { clientMessageSchema, normalizeDeviceId, type ClientMessage } from '@remora/shared';

/** What the host does with an incoming connection request. */
export type ConnectDecision = 'busy' | 'wrong-password' | 'ask-user';

/**
 * Checks a request before bothering the user: a busy host or a wrong password
 * is refused straight away, otherwise the user must explicitly accept.
 */
export function decideConnectRequest(options: {
  busy: boolean;
  expectedPassword: string;
  receivedPassword: string;
}): ConnectDecision {
  if (options.busy) return 'busy';
  if (options.receivedPassword !== options.expectedPassword) return 'wrong-password';
  return 'ask-user';
}

/** Why the viewer's form cannot be sent. */
export type FormError = 'invalid-id' | 'missing-password' | 'missing-name';

/**
 * Builds the connection request from what the viewer typed, and validates it with the
 * same schema as the server: anything the server would silently ignore is caught here.
 */
export function buildConnectRequest(form: {
  targetId: string;
  password: string;
  viewerName: string;
}): { ok: true; message: ClientMessage } | { ok: false; error: FormError } {
  const result = clientMessageSchema.safeParse({
    type: 'connect-request',
    targetId: normalizeDeviceId(form.targetId),
    password: form.password,
    viewerName: form.viewerName,
  });
  if (result.success) return { ok: true, message: result.data };

  const field = result.error.issues[0]?.path[0];
  if (field === 'password') return { ok: false, error: 'missing-password' };
  if (field === 'viewerName') return { ok: false, error: 'missing-name' };
  return { ok: false, error: 'invalid-id' };
}
