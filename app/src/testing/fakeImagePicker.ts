// expo-image-picker in memory (app-capture design D7): the iOS photo picker is a native boundary,
// which jest does not draw. `renderApp` mocks `expo-image-picker` with `fakeImagePickerModule`.
// As the native one, it copies the chosen photo to `Library/Caches/ImagePicker`, under a name of
// its own. Imported by tests only.
import { putCacheFile } from './fakeFileSystem';

export type PickerAnswer =
  /** The user chooses this photo: its name in the library, and its bytes. */
  | { kind: 'photo'; name: string; bytes: Uint8Array }
  /** The user closes the picker. */
  | { kind: 'cancelled' }
  /** iOS cannot give the photo (not downloaded from iCloud, unreadable). */
  | { kind: 'unreadable' };

export const pickerAnswers = {
  photo: (name: string, bytes: Uint8Array = new Uint8Array([1, 2, 3])): PickerAnswer => ({
    kind: 'photo',
    name,
    bytes,
  }),
  cancelled: (): PickerAnswer => ({ kind: 'cancelled' }),
  unreadable: (): PickerAnswer => ({ kind: 'unreadable' }),
};

export class FakeImagePicker {
  /** The options of each opening, in order. */
  readonly openings: unknown[] = [];
  private script: PickerAnswer[] = [];

  /** Scripts what the user does at the next openings; the picker is cancelled otherwise. */
  answer(...next: PickerAnswer[]): this {
    this.script.push(...next);
    return this;
  }

  async open(options: unknown) {
    this.openings.push(options);
    const answer = this.script.shift() ?? pickerAnswers.cancelled();
    if (answer.kind === 'unreadable') {
      throw new Error('FailedToReadImage');
    }
    if (answer.kind === 'cancelled') {
      return { canceled: true, assets: null };
    }
    const extension = answer.name.split('.').at(-1) ?? '';
    const uri = putCacheFile(
      `ImagePicker/photo-${this.openings.length}.${extension}`,
      answer.bytes,
    );
    // `fileSize` is wrong on purpose: the app measures the file itself.
    const asset = { uri, width: 100, height: 100, fileName: answer.name, fileSize: 1 };
    return { canceled: false, assets: [asset] };
  }
}

const picker = { current: new FakeImagePicker() };

/** A new picker, which the module uses from now on. */
export function resetImagePicker(): FakeImagePicker {
  picker.current = new FakeImagePicker();
  return picker.current;
}

/** The module `expo-image-picker` is replaced by. */
export const fakeImagePickerModule = {
  launchImageLibraryAsync: (options?: unknown) => picker.current.open(options),
  UIImagePickerPreferredAssetRepresentationMode: {
    Automatic: 'automatic',
    Compatible: 'compatible',
    Current: 'current',
  },
};
