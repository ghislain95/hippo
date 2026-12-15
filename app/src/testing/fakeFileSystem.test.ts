import {
  answerUploadsWith,
  cacheFileBytes,
  cacheFiles,
  emptyCaches,
  exportAnswers,
  failCopies,
  fakeFileSystemModule,
  putCacheFile,
  resetFileSystem,
} from './fakeFileSystem';
import { aTruncatedZip, aZip } from './zipBytes';

const { File, FileMode, Directory, Paths } = fakeFileSystemModule;
const URL = 'http://hippo.test/api/export';

function exportFolder() {
  const folder = new Directory(Paths.cache, 'export');
  folder.create({ intermediates: true, idempotent: true });
  return folder;
}

describe('the fake file system of the export', () => {
  test('a download lands in the folder under the name the server gives, and is recorded', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.zip('hippo-export-2026-12-07.zip', [1_000_000]);
    const progress: number[] = [];

    const file = await File.downloadFileAsync(URL, exportFolder(), {
      headers: { Authorization: 'Bearer t' },
      idempotent: true,
      onProgress: ({ bytesWritten }) => progress.push(bytesWritten),
    });

    expect(file.uri).toBe('file:///cache/export/hippo-export-2026-12-07.zip');
    expect(file.exists).toBe(true);
    expect(progress).toEqual([1_000_000]);
    expect(server.cacheFiles()).toEqual(['export/hippo-export-2026-12-07.zip']);
    expect(server.downloads).toEqual([
      {
        url: URL,
        headers: { Authorization: 'Bearer t' },
        destination: 'file:///cache/export/',
        idempotent: true,
        aborted: false,
      },
    ]);
  });

  test('an error status, a broken connection or a missing folder rejects and writes nothing', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.status(500);
    await expect(File.downloadFileAsync(URL, exportFolder())).rejects.toThrow('500');
    server.answer = exportAnswers.broken();
    await expect(File.downloadFileAsync(URL, exportFolder())).rejects.toThrow();
    server.answer = exportAnswers.zip();
    await expect(
      File.downloadFileAsync(URL, new Directory(Paths.cache, 'missing')),
    ).rejects.toThrow();

    expect(server.cacheFiles()).toEqual([]);
  });

  test('a held download reports progress until released, or rejects when aborted', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.held();
    const progress: number[] = [];
    const download = File.downloadFileAsync(URL, exportFolder(), {
      onProgress: ({ bytesWritten, totalBytes }) => progress.push(bytesWritten, totalBytes),
    });

    server.progress(2_400_000);
    server.release(exportAnswers.zip('a.zip'));

    await expect(download).resolves.toMatchObject({ name: 'a.zip' });
    expect(progress).toEqual([2_400_000, -1]);

    const controller = new AbortController();
    const aborted = File.downloadFileAsync(URL, exportFolder(), { signal: controller.signal });
    controller.abort();
    await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
    expect(server.downloads[1]?.aborted).toBe(true);
  });

  test('files left at launch are in the caches, and a folder deleted takes its files', () => {
    const server = resetFileSystem(['export/old.zip']);
    const folder = new Directory(Paths.cache, 'export');

    expect(folder.list().map((entry) => entry.name)).toEqual(['old.zip']);
    folder.delete();

    expect(folder.exists).toBe(false);
    expect(server.cacheFiles()).toEqual([]);
  });

  test('progress and release without a running download fail the test', async () => {
    const server = resetFileSystem();

    expect(() => server.progress(1)).toThrow('No download is running');
    expect(() => server.release(exportAnswers.zip())).toThrow('No download is running');

    server.answer = exportAnswers.held();
    const download = File.downloadFileAsync(URL, exportFolder());
    server.release(exportAnswers.zip());
    await download;
    expect(() => server.progress(1)).toThrow('No download is running');
  });

  test('a handle reads what the download wrote, from its offset, until closed', async () => {
    const server = resetFileSystem();
    const zip = aZip();
    server.answer = exportAnswers.zip('a.zip', [], zip);
    const file = await File.downloadFileAsync(URL, exportFolder());

    const handle = file.open(FileMode.ReadOnly);
    expect(handle.size).toBe(zip.length);
    handle.offset = zip.length - 4;
    expect(await handle.readBytes(100)).toEqual(zip.slice(-4));
    expect(handle.offset).toBe(zip.length);
    expect(await handle.readBytes(10)).toEqual(new Uint8Array(0));

    handle.close();
    expect(handle.size).toBeNull();
    await expect(handle.readBytes(1)).rejects.toThrow('closed');
    expect(() => new File(Paths.cache, 'missing.zip').open()).toThrow('does not exist');
  });

  test('a truncated answer writes a zip cut before its central directory', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.truncated('cut.zip');

    const file = await File.downloadFileAsync(URL, exportFolder());

    expect(file.open().size).toBe(aTruncatedZip().length);
  });

  test('a closed handle refuses its offset; open handles are counted', async () => {
    const server = resetFileSystem();
    const file = await File.downloadFileAsync(URL, exportFolder());

    const handle = file.open(FileMode.ReadOnly);
    expect(server.openHandles()).toBe(1);
    handle.close();

    expect(server.openHandles()).toBe(0);
    expect(() => {
      handle.offset = 0;
    }).toThrow('closed');
  });

  test('reads can be capped, end early, or fail; opening can fail', async () => {
    const server = resetFileSystem();
    server.answer = exportAnswers.zip(
      'a.zip',
      [],
      aZip({ entries: [{ name: 'a', text: 'x'.repeat(10_000) }] }),
    );
    const file = await File.downloadFileAsync(URL, exportFolder());

    server.reads = { limit: 4_096 };
    const capped = file.open(FileMode.ReadOnly);
    expect(await capped.readBytes(8_000)).toHaveLength(4_096);
    capped.close();

    server.reads = { limit: 4_096, endEarly: true };
    const early = file.open(FileMode.ReadOnly);
    expect(await early.readBytes(8_000)).toHaveLength(4_096);
    expect(await early.readBytes(8_000)).toHaveLength(0);
    early.close();

    server.reads = { fail: true };
    const failing = file.open(FileMode.ReadOnly);
    await expect(failing.readBytes(1)).rejects.toThrow('read');
    failing.close();

    server.failOpen = true;
    expect(() => file.open(FileMode.ReadOnly)).toThrow('open');
    expect(server.openHandles()).toBe(0);
  });
});

describe('the fake file system of the captures', () => {
  const BYTES = new Uint8Array([1, 2, 3]);

  test('a copy needs its folder, a free name and room on the disk', async () => {
    resetFileSystem();
    const file = new File(putCacheFile('a.png', BYTES));
    const folder = new Directory(Paths.cache, 'captures');

    await expect(file.copy(new File(folder, 'b.png'))).rejects.toThrow('copied');
    folder.create();
    await file.copy(new File(folder, 'b.png'));
    await expect(file.copy(new File(folder, 'b.png'))).rejects.toThrow('already exists');
    await file.copy(new File(folder, 'b.png'), { overwrite: true });
    failCopies(true);
    await expect(file.copy(new File(folder, 'c.png'))).rejects.toThrow('copied');

    expect(cacheFiles()).toEqual(['a.png', 'captures/b.png']);
    expect(cacheFileBytes('captures/b.png')).toEqual(BYTES);
    expect([file.size, new File(folder, 'c.png').size]).toEqual([3, 0]);
    emptyCaches();
    expect(cacheFiles()).toEqual([]);
  });

  test('an upload reaches the server given, or rejects before it', async () => {
    resetFileSystem();
    const file = new File(putCacheFile('a.png', BYTES));
    const server = jest.fn(async () => ({ status: 201, body: '{}', headers: {} }));
    answerUploadsWith(server);
    const options = { uploadType: fakeFileSystemModule.UploadType.MULTIPART };

    expect(await file.upload(URL, options)).toEqual({ status: 201, body: '{}', headers: {} });
    const controller = new AbortController();
    controller.abort();
    await expect(file.upload(URL, { ...options, signal: controller.signal })).rejects.toMatchObject(
      { name: 'AbortError' },
    );
    await expect(file.upload(URL)).rejects.toThrow('multipart');
    file.delete();
    await expect(file.upload(URL, options)).rejects.toThrow('UnableToUpload');

    expect(server).toHaveBeenCalledTimes(1);
  });
});
