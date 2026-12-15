import {
  launchImageLibraryAsync,
  UIImagePickerPreferredAssetRepresentationMode,
} from 'expo-image-picker';
import { useCallback, useEffect, useRef, type Dispatch } from 'react';

import { captureFiles, clearPickedImages, imageSize } from '@/features/offline/queue/captureFiles';

import type { CaptureFormAction, PickedPhoto } from './captureForm';

/**
 * Opens the iOS photo picker for the form (app-capture design D7), one at a time. No file of a photo
 * that was not saved outlives the sheet (RG-92): the picker's folder is emptied when it closes, and
 * a photo iOS gives later, downloaded from iCloud, is deleted at once.
 */
export function usePhotoPicker(dispatch: Dispatch<CaptureFormAction>): () => void {
  const open = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearPickedImages();
    };
  }, []);

  return useCallback(() => {
    if (open.current) {
      return;
    }
    open.current = true;
    dispatch({ type: 'choosing' });
    void pickPhoto().then((photo) => {
      open.current = false;
      if (mounted.current) {
        dispatch({ type: 'photo', photo });
      } else if (photo?.kind === 'chosen') {
        captureFiles.discardPicked(photo.uri);
      }
    });
  }, [dispatch]);
}

/**
 * One photo of the library, its file copied by iOS as the library holds it, neither compressed nor
 * converted (RG-38); null when the user closes the picker. Never rejects: a native error names the
 * photo, only its category is kept (design D12).
 */
async function pickPhoto(): Promise<PickedPhoto | null> {
  try {
    const { canceled, assets } = await launchImageLibraryAsync({
      mediaTypes: 'images',
      quality: 1,
      preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Current,
    });
    const uri = assets?.[0]?.uri;
    if (canceled || uri === undefined) {
      return null;
    }
    // Measured on the file itself (RG-02), never the picker's `fileSize`.
    const size = imageSize(uri);
    return size
      ? { kind: 'chosen', uri, extension: extensionOf(uri), size }
      : { kind: 'unreadable' };
  } catch {
    return { kind: 'unreadable' };
  }
}

/** The extension of a file, without its dot; empty without any. */
function extensionOf(uri: string): string {
  return /\.([^./]+)$/.exec(uri)?.[1] ?? '';
}
