// expo-file-system in memory (settings design D6): the caches folder, its files and folders, and
// the native download, answered by a `FakeExport` apart from the writes. `renderApp` mocks
// `expo-file-system` with `fakeFileSystemModule`. Only what `api/download.ts` uses is there: the
// classes `File`, `Directory` and `Paths`, `File.downloadFileAsync`. Imported by tests only.

const CACHE = 'file:///cache/';

/** What the phone holds: the uris of its folders (with a trailing slash) and of its files. */
const disk = { folders: new Set<string>([CACHE]), files: new Set<string>() };

/** The server of the downloads, changed by each `renderApp`. */
const servers: { current: FakeExport | null } = { current: null };

type Part = string | FakeFile | FakeDirectory;

function joined(parts: Part[]): string {
  const [first = '', ...rest] = parts.map((part) => (typeof part === 'string' ? part : part.uri));
  return [first.replace(/\/+$/, ''), ...rest.map((part) => part.replace(/^\/+|\/+$/g, ''))]
    .filter((part) => part !== '')
    .join('/');
}

function parentOf(uri: string): string {
  return uri.replace(/[^/]+\/?$/, '');
}

class FakeDirectory {
  readonly uri: string;

  constructor(...parts: Part[]) {
    this.uri = `${joined(parts)}/`;
  }

  get exists(): boolean {
    return disk.folders.has(this.uri);
  }

  get name(): string {
    return this.uri.replace(/\/$/, '').split('/').at(-1) ?? '';
  }

  create({ intermediates = false, idempotent = false } = {}): void {
    if (this.exists) {
      if (!idempotent) {
        throw new Error('The folder already exists');
      }
      return;
    }
    const parent = parentOf(this.uri);
    if (!disk.folders.has(parent)) {
      if (!intermediates) {
        throw new Error('The parent folder does not exist');
      }
      new FakeDirectory(parent).create({ intermediates, idempotent: true });
    }
    disk.folders.add(this.uri);
  }

  delete(): void {
    if (!this.exists) {
      throw new Error('The folder does not exist');
    }
    for (const set of [disk.folders, disk.files]) {
      for (const uri of [...set].filter((u) => u.startsWith(this.uri))) {
        set.delete(uri);
      }
    }
  }

  list(): (FakeFile | FakeDirectory)[] {
    const child = (uri: string) => uri !== this.uri && parentOf(uri) === this.uri;
    return [
      ...[...disk.folders].filter(child).map((uri) => new FakeDirectory(uri)),
      ...[...disk.files].filter(child).map((uri) => new FakeFile(uri)),
    ];
  }
}

type DownloadProgress = { bytesWritten: number; totalBytes: number };
type DownloadOptions = {
  headers?: Record<string, string>;
  idempotent?: boolean;
  onProgress?: (progress: DownloadProgress) => void;
  signal?: AbortSignal;
};

class FakeFile {
  readonly uri: string;

  constructor(...parts: Part[]) {
    this.uri = joined(parts);
  }

  get exists(): boolean {
    return disk.files.has(this.uri);
  }

  get name(): string {
    return this.uri.split('/').at(-1) ?? '';
  }

  delete(): void {
    if (!this.exists) {
      throw new Error('The file does not exist');
    }
    disk.files.delete(this.uri);
  }

  static downloadFileAsync(
    url: string,
    destination: FakeDirectory | FakeFile,
    options: DownloadOptions = {},
  ): Promise<FakeFile> {
    const server = servers.current;
    if (server === null) {
      return Promise.reject(new Error('No export server in this test'));
    }
    return server.download(url, destination, options);
  }
}

/** The module `expo-file-system` is replaced by. */
export const fakeFileSystemModule = {
  File: FakeFile,
  Directory: FakeDirectory,
  Paths: {
    get cache() {
      return new FakeDirectory(CACHE);
    },
  },
};

export type ExportAnswer =
  /** 200, the archive named by the server, after these progress events (bytes written). */
  | { kind: 'zip'; name: string; progress: number[] }
  /** A non-2xx status: the native download rejects and writes no file. */
  | { kind: 'status'; status: number }
  /** The connection breaks: the download rejects and writes no file. */
  | { kind: 'broken' }
  /** The test sends progress events (`progress`), then ends the download (`release`). */
  | { kind: 'held' };

/** How a download ends: every answer but `held`. */
export type ExportEnd = Exclude<ExportAnswer, { kind: 'held' }>;

export const exportAnswers = {
  zip: (name = 'hippo-export-2026-12-03.zip', progress: number[] = []): ExportEnd => ({
    kind: 'zip',
    name,
    progress,
  }),
  status: (status: number): ExportEnd => ({ kind: 'status', status }),
  broken: (): ExportEnd => ({ kind: 'broken' }),
  held: (): ExportAnswer => ({ kind: 'held' }),
};

export type SeenDownload = {
  url: string;
  headers: Record<string, string>;
  /** The uri of the folder or the file asked as destination. */
  destination: string;
  idempotent: boolean;
  aborted: boolean;
};

type Running = {
  options: DownloadOptions;
  end: (answer: ExportEnd) => void;
};

/** GET /api/export downloaded natively: each download takes `answer`, until the test changes it. */
export class FakeExport {
  readonly downloads: SeenDownload[] = [];
  answer: ExportAnswer = exportAnswers.zip();

  private running: Running | null = null;

  /** Tells the running download that `bytesWritten` bytes were written (no Content-Length). */
  progress(bytesWritten: number): void {
    this.current().options.onProgress?.({ bytesWritten, totalBytes: -1 });
  }

  /** Ends the running download with `answer`. */
  release(answer: ExportEnd): void {
    this.current().end(answer);
  }

  /** The held download; a test that speaks to none is wrong. */
  private current(): Running {
    if (this.running === null) {
      throw new Error('No download is running');
    }
    return this.running;
  }

  /** The files of the caches, by their path under it (`export/hippo-export-….zip`). */
  cacheFiles(): string[] {
    return [...disk.files]
      .filter((uri) => uri.startsWith(CACHE))
      .map((uri) => uri.slice(CACHE.length))
      .sort();
  }

  download(
    url: string,
    destination: FakeDirectory | FakeFile,
    options: DownloadOptions,
  ): Promise<FakeFile> {
    const seen: SeenDownload = {
      url,
      headers: { ...options.headers },
      destination: destination.uri,
      idempotent: options.idempotent ?? false,
      aborted: false,
    };
    this.downloads.push(seen);
    return new Promise<FakeFile>((resolve, reject) => {
      const end = (answer: ExportEnd) => {
        this.running = null;
        options.signal?.removeEventListener('abort', abort);
        if (answer.kind === 'status') {
          reject(new Error(`UnableToDownload: the server answered ${answer.status}`));
        } else if (answer.kind === 'broken') {
          reject(new Error('UnableToDownload: the network connection was lost'));
        } else {
          answer.progress.forEach((bytesWritten) => {
            options.onProgress?.({ bytesWritten, totalBytes: -1 });
          });
          // The native download moves the file into a folder that must exist.
          const folder =
            destination instanceof FakeDirectory ? destination.uri : parentOf(destination.uri);
          if (!disk.folders.has(folder)) {
            reject(new Error('UnableToDownload: the destination folder does not exist'));
            return;
          }
          const file =
            destination instanceof FakeDirectory
              ? new FakeFile(destination, answer.name)
              : destination;
          if (file.exists && !seen.idempotent) {
            reject(new Error('DestinationAlreadyExists'));
            return;
          }
          disk.files.add(file.uri);
          resolve(file);
        }
      };
      const abort = () => {
        this.running = null;
        seen.aborted = true;
        const error = new Error('The download was aborted');
        error.name = 'AbortError';
        reject(error);
      };
      if (options.signal?.aborted) {
        abort();
        return;
      }
      options.signal?.addEventListener('abort', abort);
      const { answer } = this;
      if (answer.kind === 'held') {
        this.running = { options, end };
      } else {
        end(answer);
      }
    });
  }
}

/**
 * A new phone: the caches folder holding `cacheFiles` (paths under it) and nothing else, its
 * downloads answered by a new `FakeExport`.
 */
export function resetFileSystem(cacheFiles: string[] = []): FakeExport {
  disk.folders = new Set([CACHE]);
  disk.files = new Set();
  for (const path of cacheFiles) {
    const file = new FakeFile(CACHE, path);
    new FakeDirectory(parentOf(file.uri)).create({ intermediates: true, idempotent: true });
    disk.files.add(file.uri);
  }
  const server = new FakeExport();
  servers.current = server;
  return server;
}
