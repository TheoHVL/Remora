import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { numberedName, ReceivedFiles, safeFileName } from './received-files.js';

describe('safeFileName', () => {
  it('keeps ordinary names as they are', () => {
    expect(safeFileName('pilote imprimante.exe')).toBe('pilote imprimante.exe');
    expect(safeFileName('Relevé été.pdf')).toBe('Relevé été.pdf');
  });

  it('never lets a name choose a folder', () => {
    expect(safeFileName('../../Windows/System32/x.dll')).toBe('x.dll');
    expect(safeFileName('..\\..\\AppData\\evil.bat')).toBe('evil.bat');
    expect(safeFileName('/etc/passwd')).toBe('passwd');
  });

  it('replaces the characters a system refuses', () => {
    expect(safeFileName('a<b>c:d"e|f?g*h.txt')).toBe('a_b_c_d_e_f_g_h.txt');
    expect(safeFileName('line\nbreak.txt')).toBe('line_break.txt');
  });

  it('avoids names reserved by Windows, hidden files and empty names', () => {
    expect(safeFileName('CON.txt')).toBe('_CON.txt');
    expect(safeFileName('nul')).toBe('_nul');
    expect(safeFileName('.bashrc')).toBe('file.bashrc');
    expect(safeFileName('..')).toBe('file');
    expect(safeFileName('report.exe. ')).toBe('report.exe');
  });

  it('shortens very long names but keeps the extension', () => {
    const name = safeFileName(`${'a'.repeat(300)}.pdf`);
    expect(name.length).toBeLessThan(255);
    expect(name.endsWith('.pdf')).toBe(true);
  });
});

describe('numberedName', () => {
  it('adds a number before the extension', () => {
    expect(numberedName('report.pdf', 0)).toBe('report.pdf');
    expect(numberedName('report.pdf', 2)).toBe('report (2).pdf');
    expect(numberedName('README', 1)).toBe('README (1)');
  });
});

describe('ReceivedFiles', () => {
  let folder: string;
  let files: ReceivedFiles;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'remora-files-'));
    files = new ReceivedFiles(() => folder);
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('saves a complete file under a free name, never overwriting one', async () => {
    await writeFile(join(folder, 'notes.txt'), 'already here');
    const handle = await files.start('notes.txt', 5);
    expect(handle).not.toBeNull();
    if (handle === null) return;
    expect(files.write(handle, new TextEncoder().encode('hel'))).toBe(true);
    expect(files.write(handle, new TextEncoder().encode('lo'))).toBe(true);

    expect(await files.finish(handle)).toBe('notes (1).txt');
    expect(await readFile(join(folder, 'notes (1).txt'), 'utf8')).toBe('hello');
    expect(await readFile(join(folder, 'notes.txt'), 'utf8')).toBe('already here');
    expect(files.savedPath(handle)).toBe(join(folder, 'notes (1).txt'));
  });

  it('receives one file at a time', async () => {
    expect(await files.start('a.txt', 1)).not.toBeNull();
    expect(await files.start('b.txt', 1)).toBeNull();
  });

  it('refuses more data than announced, and deletes the file', async () => {
    const handle = await files.start('small.txt', 2);
    if (handle === null) throw new Error('not started');
    expect(files.write(handle, new Uint8Array(3))).toBe(false);
    expect(await files.finish(handle)).toBeNull();
    expect(await readdir(folder)).toEqual([]);
  });

  it('deletes an incomplete or cancelled file', async () => {
    const incomplete = await files.start('big.bin', 10);
    if (incomplete === null) throw new Error('not started');
    files.write(incomplete, new Uint8Array(4));
    expect(await files.finish(incomplete)).toBeNull();

    const cancelled = await files.start('big.bin', 10);
    if (cancelled === null) throw new Error('not started');
    files.write(cancelled, new Uint8Array(4));
    await files.abort(cancelled);
    expect(await readdir(folder)).toEqual([]);
    // Free again for the next file.
    expect(await files.start('next.bin', 1)).not.toBeNull();
  });
});
