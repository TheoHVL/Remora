import { createWriteStream, type WriteStream } from 'node:fs';
import { open, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { MAX_FILE_NAME_LENGTH, MAX_FILE_SIZE } from '@remora/shared';

/** Windows refuses these names, whatever the extension ("con.txt" too). */
const RESERVED_NAMES = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
/** Added to the file's name while it is being received. */
const PART_SUFFIX = '.remora-part';
/** How many "name (n).ext" are tried before giving up. */
const MAX_NUMBERED_NAMES = 1_000;

/**
 * Turns a file name received from the other computer into a harmless one: no folder
 * (so "../../Windows/x.dll" stays in the Downloads folder), no character that a system
 * refuses, and no name reserved by Windows.
 */
export function safeFileName(received: string): string {
  // Only the last part: a name can't choose a folder.
  let name = received.split(/[/\\]/).pop() ?? '';
  // Characters forbidden on Windows, and invisible control characters.
  // eslint-disable-next-line no-control-regex
  name = name.replace(/[<>:"|?*\u0000-\u001f\u007f]/g, '_');
  // Windows removes the dots and spaces at the end: "file.exe." would become "file.exe".
  name = name.replace(/[. ]+$/, '').trim();
  // Room for " (999)" and the suffix of a file being received.
  const room = MAX_FILE_NAME_LENGTH - PART_SUFFIX.length - 6;
  if (name.length > room) {
    const extension = extname(name).slice(0, 20);
    name = name.slice(0, room - extension.length) + extension;
  }
  const base = name.split('.')[0] ?? '';
  if (RESERVED_NAMES.test(base)) name = `_${name}`;
  // Nothing left (e.g. ".." or "???"), or a hidden file on Linux: a plain name.
  if (name === '' || name.startsWith('.')) name = `file${name}`;
  return name;
}

/** "report.pdf", then "report (1).pdf", "report (2).pdf"... */
export function numberedName(name: string, n: number): string {
  if (n === 0) return name;
  const extension = extname(name);
  return `${name.slice(0, name.length - extension.length)} (${String(n)})${extension}`;
}

interface Transfer {
  /** Name cleaned by safeFileName: the final one may get a number. */
  name: string;
  size: number;
  partPath: string;
  stream: WriteStream;
  written: number;
  failed: boolean;
}

/**
 * Files received from the other computer. The page only gives the data: the main process alone
 * decides where it is written (the Downloads folder), never with a name it did not clean.
 * One file at a time.
 */
export class ReceivedFiles {
  private nextHandle = 1;
  private current: { handle: number; transfer: Transfer } | null = null;
  /** Files saved since the app started, to show them in their folder. */
  private readonly saved = new Map<number, string>();

  constructor(private readonly folder: () => string) {}

  /**
   * Starts receiving a file. Returns its handle, used for the next calls, or `null` if the
   * file can't be written (already receiving one, size refused, folder unavailable).
   */
  async start(receivedName: string, size: number): Promise<number | null> {
    if (this.current) return null;
    if (!Number.isInteger(size) || size < 1 || size > MAX_FILE_SIZE) return null;
    const name = safeFileName(receivedName);
    const folder = this.folder();
    // A free name for the part file: "wx" fails if it already exists, nothing is overwritten.
    for (let n = 0; n < MAX_NUMBERED_NAMES; n++) {
      const partPath = join(folder, numberedName(name, n) + PART_SUFFIX);
      try {
        const file = await open(partPath, 'wx');
        const stream = createWriteStream('', { fd: file });
        const transfer: Transfer = { name, size, partPath, stream, written: 0, failed: false };
        stream.on('error', (error) => {
          console.error('File write failed', error);
          transfer.failed = true;
        });
        const handle = this.nextHandle++;
        this.current = { handle, transfer };
        return handle;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
          console.error('Cannot create the received file', error);
          return null;
        }
      }
    }
    return null;
  }

  /** Writes the next part of the file. Returns `false` if the transfer must stop. */
  write(handle: number, data: Uint8Array): boolean {
    const transfer = this.transfer(handle);
    if (!transfer || transfer.failed) return false;
    transfer.written += data.byteLength;
    // Never more than announced (and accepted by the user).
    if (transfer.written > transfer.size) {
      transfer.failed = true;
      return false;
    }
    transfer.stream.write(data);
    return true;
  }

  /**
   * Once all the data is written: gives the file its final name (a free one, nothing is
   * overwritten) and returns it. `null` if the file is incomplete or could not be written:
   * it is then deleted.
   */
  async finish(handle: number): Promise<string | null> {
    const transfer = this.transfer(handle);
    if (!transfer) return null;
    this.current = null;
    await closeStream(transfer.stream);
    if (transfer.failed || transfer.written !== transfer.size) {
      await rm(transfer.partPath, { force: true });
      return null;
    }
    const folder = this.folder();
    for (let n = 0; n < MAX_NUMBERED_NAMES; n++) {
      const name = numberedName(transfer.name, n);
      const path = join(folder, name);
      try {
        // Takes the name ("wx": only if free), then puts the received file in its place.
        await writeFile(path, '', { flag: 'wx' });
        await rename(transfer.partPath, path);
        await markAsDownloaded(path);
        this.saved.set(handle, path);
        return name;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
          console.error('Cannot save the received file', error);
          await rm(path, { force: true });
          break;
        }
      }
    }
    await rm(transfer.partPath, { force: true });
    return null;
  }

  /** Stops receiving (cancelled, or the session ended) and deletes what was written. */
  async abort(handle: number): Promise<void> {
    const transfer = this.transfer(handle);
    if (!transfer) return;
    this.current = null;
    await closeStream(transfer.stream);
    await rm(transfer.partPath, { force: true });
  }

  /** Stops the file being received, if any (the window was closed). */
  async abortCurrent(): Promise<void> {
    if (this.current) await this.abort(this.current.handle);
  }

  /** Where a received file was saved, to show it in its folder. */
  savedPath(handle: number): string | null {
    return this.saved.get(handle) ?? null;
  }

  private transfer(handle: number): Transfer | null {
    return this.current?.handle === handle ? this.current.transfer : null;
  }
}

/** Resolves once the file is closed (written to the disk), even after a write error. */
function closeStream(stream: WriteStream): Promise<void> {
  return new Promise((resolve) => {
    if (stream.closed) {
      resolve();
      return;
    }
    stream.once('close', () => {
      resolve();
    });
    if (!stream.destroyed) stream.end();
  });
}

/**
 * Windows: marks the file as coming from the Internet, like a browser does ("Mark of the
 * Web"). Opening a received program then shows the system's usual warning (SmartScreen).
 * Other systems have no such mark: nothing to do.
 */
async function markAsDownloaded(path: string): Promise<void> {
  if (process.platform !== 'win32') return;
  try {
    await writeFile(`${path}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n');
  } catch {
    // Not NTFS (e.g. a USB key in FAT32): the file is still saved, without the mark.
  }
}
