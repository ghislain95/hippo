import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Share } from 'react-native';

import { clearExports, downloadExport } from '@/api/download';
import { confirm } from '@/features/classification/dialogs';

import { exportConfirmation, exportTexts } from './texts';

export type ExportState =
  | { kind: 'idle' }
  /** Confirmed, downloading: the bytes received so far. */
  | { kind: 'running'; bytesWritten: number };

/** « L'export n'a pas abouti. »; true to ask the confirmation again. */
function askRetry(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(exportTexts.failed, undefined, [
      { text: exportTexts.cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: exportTexts.retry, onPress: () => resolve(true) },
    ]);
  });
}

/**
 * The Markdown export (RG-91, RG-92, settings design D6): a confirmation, then the native download
 * into the caches with its progress, then the share sheet; the archive is deleted once the sheet
 * closes, whatever was done in it, or when the download fails. One at a time. Réglages closed
 * during the download stops it, and nothing opens over another screen.
 */
export function useExport(): { state: ExportState; start: () => void } {
  const [state, setState] = useState<ExportState>({ kind: 'idle' });
  const running = useRef(false);
  const mounted = useRef(true);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);

  /** One download and its share sheet; true when it failed (not when Réglages closed). */
  const download = useCallback(async (): Promise<boolean> => {
    const abort = new AbortController();
    controller.current = abort;
    setState({ kind: 'running', bytesWritten: 0 });
    try {
      clearExports();
      const uri = await downloadExport({
        signal: abort.signal,
        onProgress: ({ bytesWritten }) => {
          if (mounted.current) {
            setState({ kind: 'running', bytesWritten });
          }
        },
      });
      if (mounted.current) {
        await Share.share({ url: uri });
      }
      return false;
    } catch {
      // Its kind only: an abort is Réglages closed, anything else a failed export (design D8).
      return !abort.signal.aborted;
    } finally {
      clearExports();
      controller.current = null;
      if (mounted.current) {
        setState({ kind: 'idle' });
      }
    }
  }, []);

  const start = useCallback(async () => {
    if (running.current) {
      return;
    }
    running.current = true;
    try {
      // « Réessayer » asks the confirmation again.
      while ((await confirm(exportConfirmation)) && mounted.current) {
        const failed = await download();
        if (!failed || !mounted.current || !(await askRetry())) {
          break;
        }
      }
    } finally {
      running.current = false;
    }
  }, [download]);

  return { state, start: () => void start() };
}
