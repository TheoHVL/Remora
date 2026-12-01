import type { InputEvent } from '@remora/shared';
import { RemoteInput } from './remote-input.js';

/**
 * Separate process (Electron "utility process") that reproduces the viewer's mouse and
 * keyboard. It owns NO window, and that is the point: on Windows, pressing a title bar button
 * (minimize, maximize...) of one of Remora's windows pauses the process that owns that window
 * until the button is released. If the clicks were simulated from that same process, the
 * "release" could never be sent: deadlock. Here, nothing can pause the input process.
 */

/** Messages sent by the main process. */
export type InputProcessMessage =
  { kind: 'enable'; enabled: boolean } | { kind: 'input'; event: InputEvent };

const remoteInput = new RemoteInput();

process.parentPort.on('message', ({ data }: { data: InputProcessMessage }) => {
  if (data.kind === 'enable') remoteInput.setEnabled(data.enabled);
  else remoteInput.handle(data.event);
});
