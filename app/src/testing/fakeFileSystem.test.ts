import { exportAnswers, fakeFileSystemModule, resetFileSystem } from './fakeFileSystem';

const { File, Directory, Paths } = fakeFileSystemModule;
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
});
