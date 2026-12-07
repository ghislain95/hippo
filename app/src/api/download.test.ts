// The native download of the export, called directly (settings design D6, « Complete archive
// check »): the check of the archive and what it leaves, apart from the screen's own clearing.
import { exportAnswers, fakeFileSystemModule, resetFileSystem } from '@/testing/fakeFileSystem';
import { aZip } from '@/testing/zipBytes';

import { downloadExport } from './download';
import { ZIP_TAIL_BYTES } from './zipCheck';

jest.mock(
  'expo-file-system',
  () =>
    jest.requireActual<typeof import('@/testing/fakeFileSystem')>('@/testing/fakeFileSystem')
      .fakeFileSystemModule,
);
jest.mock('@/config', () => ({
  readConfig: () => ({ apiUrl: 'http://hippo.test', apiToken: 'test-token' }),
}));

const NAME = 'hippo-export-2026-12-07.zip';
const download = () =>
  downloadExport({ onProgress: () => undefined, signal: new AbortController().signal });

describe('An archive is shared only if it is complete', () => {
  test('a complete archive is kept for the share sheet, its file closed', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.zip(NAME);

    expect(await download()).toBe(`file:///cache/export/${NAME}`);
    expect(server.cacheFiles()).toEqual([`export/${NAME}`]);
    expect(server.openHandles()).toBe(0);
  });

  test('an incomplete archive is deleted by the download itself', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.truncated(NAME);

    await expect(download()).rejects.toThrow();

    expect(server.cacheFiles()).toEqual([]);
    expect(
      new fakeFileSystemModule.File(fakeFileSystemModule.Paths.cache, 'export', NAME).exists,
    ).toBe(false);
    expect(server.openHandles()).toBe(0);
  });

  test('a large archive read in pieces', async () => {
    const server = resetFileSystem();
    const zip = aZip({ entries: [{ name: 'big.md', text: 'a'.repeat(200_000) }] });
    expect(zip.length).toBeGreaterThan(ZIP_TAIL_BYTES);
    server.answer = exportAnswers.zip(NAME, [], zip);
    server.reads = { limit: 4_096 };

    expect(await download()).toBe(`file:///cache/export/${NAME}`);
    expect(server.openHandles()).toBe(0);
  });

  test('a read that ends before the end of the file is refused', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.zip(NAME);
    server.reads = { limit: 16, endEarly: true };

    await expect(download()).rejects.toThrow();

    expect(server.cacheFiles()).toEqual([]);
    expect(server.openHandles()).toBe(0);
  });

  test('a read that fails is refused and leaves nothing', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.zip(NAME);
    server.reads = { fail: true };

    await expect(download()).rejects.toThrow();

    expect(server.cacheFiles()).toEqual([]);
    expect(server.openHandles()).toBe(0);
  });

  test('a file that cannot be opened is refused and leaves nothing', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.zip(NAME);
    server.failOpen = true;

    await expect(download()).rejects.toThrow();

    expect(server.cacheFiles()).toEqual([]);
    expect(server.openHandles()).toBe(0);
  });
});
