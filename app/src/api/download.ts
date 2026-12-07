// The native download of the export (settings design D6): the one HTTP call of the app outside
// `client.ts`, for the one body that is not JSON (contract 0.8.0: an archive of hundreds of MB
// never goes through JavaScript memory). The only importer of expo-file-system. Nothing is logged:
// the URL, the token and the file's path stay here.
import { Directory, File, Paths } from 'expo-file-system';

import { readConfig } from '@/config';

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
 * gives; resolves with the file's URI. Rejects on an error status, a broken connection (the server
 * aborts a failed archive, so a truncated one is never complete) or `signal`, leaving no file.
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
  return file.uri;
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
