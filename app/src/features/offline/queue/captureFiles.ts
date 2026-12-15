// The images of the captures to send (app-capture design D7), in `Library/Caches`, out of the
// iPhone's backups (RG-92): iOS may delete them for room. With `api/download.ts` and
// `api/upload.ts`, the only importer of expo-file-system. Nothing is logged.
import { Directory, File, Paths } from 'expo-file-system';

/** The images of the queue, by the name of their file (`imageFileName`). */
export type CaptureFiles = {
  /**
   * Copies the picker's file `uri` to `name`, as it is, and answers its size in bytes. A copy,
   * not a move: the sheet still holds its photo when the capture cannot be kept. Rejects when the
   * file cannot be copied.
   */
  keep(uri: string, name: string): Promise<number>;
  /** Deletes the picker's file, once its capture is in the queue. */
  discardPicked(uri: string): void;
  uriOf(name: string): string;
  exists(name: string): boolean;
  delete(name: string): void;
  /** Once the stores are open, before anything is sent: deletes every image but `kept`. */
  sweep(kept: ReadonlySet<string>): void;
};

const imagesFolder = () => new Directory(Paths.cache, 'captures');
/** Where expo-image-picker copies a chosen photo (`MediaHandler.swift`, `generateUrl`). */
const pickerFolder = () => new Directory(Paths.cache, 'ImagePicker');
/** Where expo-file-system writes the body of an upload (`FileSystemUploadTask.swift`). */
const uploadsFolder = () => new Directory(Paths.cache, 'uploads');

const imageFile = (name: string) => new File(imagesFolder(), name);

export const captureFiles: CaptureFiles = {
  async keep(uri, name) {
    imagesFolder().create({ intermediates: true, idempotent: true });
    const file = imageFile(name);
    await new File(uri).copy(file, { overwrite: true });
    return file.size;
  },
  discardPicked: (uri) => deleteIfThere(new File(uri)),
  uriOf: (name) => imageFile(name).uri,
  exists: (name) => imageFile(name).exists,
  delete: (name) => deleteIfThere(imageFile(name)),
  sweep(kept) {
    for (const entry of entriesOf(imagesFolder())) {
      if (!kept.has(entry.name)) {
        deleteIfThere(entry);
      }
    }
  },
};

/** Deletes every photo the picker gave: once the sheet is closed (RG-92). */
export function clearPickedImages(): void {
  deleteIfThere(pickerFolder());
}

/**
 * Deletes what a killed app left of a photo being chosen or of an upload. At launch only, and at
 * once, without waiting for the stores: a photo chosen or an upload started later must stay.
 */
export function clearLeftoverPhotos(): void {
  clearPickedImages();
  deleteIfThere(uploadsFolder());
}

/** The size in bytes of a photo the picker gave, measured on its file; null when it is gone. */
export function imageSize(uri: string): number | null {
  const file = new File(uri);
  return file.exists ? file.size : null;
}

function entriesOf(folder: Directory): (File | Directory)[] {
  try {
    return folder.exists ? folder.list() : [];
  } catch {
    // The next launch sweeps again; iOS empties the caches anyway.
    return [];
  }
}

function deleteIfThere(entry: File | Directory): void {
  try {
    if (entry.exists) {
      entry.delete();
    }
  } catch {
    // Nothing to tell the user: the next launch deletes it, and iOS empties the caches anyway.
  }
}
