// expo-file-system in memory (settings design D6): the caches folder, its files and folders, and
// the native download, answered by a `FakeExport` apart from the writes. `renderApp` mocks
// `expo-file-system` with `fakeFileSystemModule`. Only what `api/download.ts` uses is there: the
// classes `File`, `Directory` and `Paths`, `File.downloadFileAsync`, `File.open` and its
// `FileHandle` (read only), `FileMode`. Imported by tests only.
import { aTruncatedZip, aZip } from './zipBytes';

const CACHE = 'file:///cache/';

/** What the phone holds: the uris of its folders (with a trailing slash), its files and their bytes. */
const disk = { folders: new Set<string>([CACHE]), files: new Map<string, Uint8Array>() };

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
    for (const uri of [...disk.folders].filter((u) => u.startsWith(this.uri))) {
      disk.folders.delete(uri);
    }
    for (const uri of [...disk.files.keys()].filter((u) => u.startsWith(this.uri))) {
      disk.files.delete(uri);
    }
  }

  list(): (FakeFile | FakeDirectory)[] {
    const child = (uri: string) => uri !== this.uri && parentOf(uri) === this.uri;
    return [
      ...[...disk.folders].filter(child).map((uri) => new FakeDirectory(uri)),
      ...[...disk.files.keys()].filter(child).map((uri) => new FakeFile(uri)),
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

  /** A handle on its bytes; the fake reads only (`FileMode.ReadOnly`). */
  open(mode: string = FileMode.ReadWrite): FakeFileHandle {
    const bytes = disk.files.get(this.uri);
    if (bytes === undefined) {
      throw new Error('The file does not exist');
    }
    if (servers.current?.failOpen) {
      throw new Error('The file cannot be opened');
    }
    return new FakeFileHandle(bytes, mode, servers.current?.reads ?? {});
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

/** expo-file-system's `FileMode`. */
const FileMode = { ReadWrite: 'rw', ReadOnly: 'r' } as const;

/** How the reads of a handle behave, set by the test on `FakeExport.reads`. */
export type ReadFaults = {
  /** The most bytes one `readBytes` answers, as a platform may. */
  limit?: number;
  /** After a first read, every read answers 0 bytes, before the end of the file. */
  endEarly?: boolean;
  /** Every read rejects. */
  fail?: boolean;
};

/** The handles opened and not closed yet. */
const handles = { open: 0 };

/** A read-only `FileHandle` on the bytes of a file, with expo-file-system's offset rules. */
class FakeFileHandle {
  private closed = false;
  private at = 0;
  private reads = 0;

  constructor(
    private readonly bytes: Uint8Array,
    readonly mode: string,
    private readonly faults: ReadFaults,
  ) {
    handles.open += 1;
  }

  get size(): number | null {
    return this.closed ? null : this.bytes.length;
  }

  get offset(): number | null {
    return this.closed ? null : this.at;
  }

  set offset(value: number | null) {
    if (this.closed) {
      throw new Error('The file handle is closed');
    }
    this.at = value ?? 0;
  }

  /** Up to `length` bytes from the offset, fewer at the end of the file; the offset advances. */
  async readBytes(length: number): Promise<Uint8Array> {
    if (this.closed) {
      throw new Error('The file handle is closed');
    }
    if (this.faults.fail) {
      throw new Error('The file cannot be read');
    }
    this.reads += 1;
    if (this.faults.endEarly && this.reads > 1) {
      return new Uint8Array(0);
    }
    const count = Math.min(length, this.faults.limit ?? length);
    const read = this.bytes.slice(this.at, this.at + count);
    this.at += read.length;
    return read;
  }

  close(): void {
    if (!this.closed) {
      this.closed = true;
      handles.open -= 1;
    }
  }
}

/** The module `expo-file-system` is replaced by. */
export const fakeFileSystemModule = {
  File: FakeFile,
  FileMode,
  Directory: FakeDirectory,
  Paths: {
    get cache() {
      return new FakeDirectory(CACHE);
    },
  },
};

export type ExportAnswer =
  /**
   * 200, the archive named by the server, after these progress events (bytes written), its bytes
   * written to the file: a complete zip, or a cut one ended cleanly.
   */
  | { kind: 'zip'; name: string; progress: number[]; bytes: Uint8Array }
  /** A non-2xx status: the native download rejects and writes no file. */
  | { kind: 'status'; status: number }
  /** The connection breaks: the download rejects and writes no file. */
  | { kind: 'broken' }
  /** The test sends progress events (`progress`), then ends the download (`release`). */
  | { kind: 'held' };

/** How a download ends: every answer but `held`. */
export type ExportEnd = Exclude<ExportAnswer, { kind: 'held' }>;

export const exportAnswers = {
  zip: (
    name = 'hippo-export-2026-12-03.zip',
    progress: number[] = [],
    bytes: Uint8Array = aZip(),
  ): ExportEnd => ({ kind: 'zip', name, progress, bytes }),
  /** A connection cut that reaches the app as a clean end: a zip without its central directory. */
  truncated: (name = 'hippo-export-2026-12-03.zip'): ExportEnd => ({
    kind: 'zip',
    name,
    progress: [],
    bytes: aTruncatedZip(),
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
  /** How the reads of the files behave. */
  reads: ReadFaults = {};
  /** Opening a file fails. */
  failOpen = false;

  /** The file handles opened and not closed. */
  openHandles(): number {
    return handles.open;
  }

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
    return [...disk.files.keys()]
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
          disk.files.set(file.uri, answer.bytes);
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
  disk.files = new Map();
  handles.open = 0;
  for (const path of cacheFiles) {
    const file = new FakeFile(CACHE, path);
    new FakeDirectory(parentOf(file.uri)).create({ intermediates: true, idempotent: true });
    disk.files.set(file.uri, new Uint8Array(0));
  }
  const server = new FakeExport();
  servers.current = server;
  return server;
}
