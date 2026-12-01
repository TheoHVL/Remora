import { inputEventSchema } from '@remora/shared';
import { RemoteInput } from './remote-input.js';

/**
 * Separate process (Electron "utility process") that reproduces the viewer's mouse and
 * keyboard. It owns NO window, and that is the point: on Windows, pressing a title bar button
 * (minimize, maximize...) of one of Remora's windows PAUSES the main process (which owns the
 * window) until the button is released. If clicks were simulated by the main process, or even
 * just went through it, the "release" could never get through: deadlock.
 *
 * So the page sends the events here DIRECTLY, on a dedicated channel (MessagePort) that the
 * main process only plugs in at startup. Nothing on this path can be paused by Windows.
 */

/** Messages sent by the main process. */
export type InputProcessMessage =
  | { kind: 'enable'; enabled: boolean }
  /** Comes with a MessagePort: the direct channel to the page. */
  | { kind: 'channel' };

const remoteInput = new RemoteInput();
let channel: Electron.MessagePortMain | null = null;

process.parentPort.on('message', ({ data, ports }) => {
  const message = data as InputProcessMessage;
  if (message.kind === 'enable') {
    remoteInput.setEnabled(message.enabled);
    return;
  }

  // A new channel (the page was loaded or reloaded): it replaces the previous one.
  channel?.close();
  channel = ports[0] ?? null;
  channel?.on('message', ({ data: input }) => {
    // The events come from the page: validated again here, the last line of defence.
    const result = inputEventSchema.safeParse(input);
    if (result.success) remoteInput.handle(result.data);
  });
  channel?.start();
});
