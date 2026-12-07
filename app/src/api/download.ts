// The native download of the export (settings design D6): the one HTTP call of the app outside
// `client.ts`, for the one body that is not JSON (contract 0.8.0: an archive of hundreds of MB
// never goes through JavaScript memory). The only importer of expo-file-system. Nothing is logged:
// the URL, the token and the file's path stay here.
import { Directory, File, FileMode, Paths } from 'expo-file-system';

import { readConfig } from '@/config';

import { isCompleteZip, ZIP_TAIL_BYTES } from './zipCheck';

/** `Library/Caches/export/`: out of the iPhone's backups, emptied after each export (RG-92). */
function exportFolder(): Directory {
  return new Directory(Paths.cache, 'export');
}

export type DownloadProgress = { bytesWritten: number };

type Options = {
  onProgress: (progress: DownloadProgress) => void;
  signal: AbortSignal;
};

/**
 * Downloads GET /api/export with the token into the export folder, under the name the server
 * gives; resolves with the file's URI once it is checked to be a complete zip. Rejects on an error
 * status, a broken connection, an incomplete archive or `signal`, leaving no file.
 */
export async function downloadExport({ onProgress, signal }: Options): Promise<string> {
  const { apiUrl, apiToken } = readConfig();
  const folder = exportFolder();
  // The native download moves the file into a folder that must exist.
  folder.create({ intermediates: true, idempotent: true });
  const file = await File.downloadFileAsync(`${apiUrl}/api/export`, folder, {
    headers: apiToken ? { Authorization: `Bearer ${apiToken}` } : {},
    idempotent: true,
    signal,
    // No Content-Length: only the bytes written are known.
    onProgress: ({ bytesWritten }) => onProgress({ bytesWritten }),
  });
  // A cut connection may end cleanly: only a complete zip is shared (backlog E4-10).
  if (!(await isComplete(file))) {
    try {
      file.delete();
    } catch {
      // The export folder is emptied after every export anyway.
    }
    throw new Error('IncompleteArchive');
  }
  return file.uri;
}

/** Reads the end of the file, never the whole of it, and checks it is a complete zip. */
async function isComplete(file: File): Promise<boolean> {
  try {
    const handle = file.open(FileMode.ReadOnly);
    try {
      const size = handle.size ?? 0;
      const wanted = Math.min(size, ZIP_TAIL_BYTES);
      handle.offset = size - wanted;
      const tail = new Uint8Array(wanted);
      let read = 0;
      // `readBytes` may answer fewer bytes than asked.
      while (read < wanted) {
        const chunk = await handle.readBytes(wanted - read);
        if (chunk.length === 0) {
          break;
        }
        tail.set(chunk, read);
        read += chunk.length;
      }
      return read === wanted && isCompleteZip(tail, size);
    } finally {
      handle.close();
    }
  } catch {
    // A file that cannot be read is no archive to share.
    return false;
  }
}

/** Deletes the export folder and anything in it: after each export, and at launch. */
export function clearExports(): void {
  try {
    const folder = exportFolder();
    if (folder.exists) {
      folder.delete();
    }
  } catch {
    // Nothing to tell the user: iOS empties the caches anyway; the next export tries again.
  }
}
