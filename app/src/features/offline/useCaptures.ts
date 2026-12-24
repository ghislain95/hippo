import { useContext } from 'react';

import type { CaptureToSend } from '@/features/offline/captures';
import type { SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

/** What tells the one who made a capture what becomes of it (capture-and-states design D5). */
export type HeardEngine = Pick<
  SyncEngine,
  'capturesToSend' | 'isSending' | 'onApplied' | 'onCaptureNotice'
>;

function useEngine(): SyncEngine {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The captures are made inside SyncProvider only');
  }
  return engine;
}

/**
 * Keeping a capture (RG-06), hearing what becomes of it, and removing one, through the engine of
 * `SyncProvider` (app-capture design D1, D9). `capture` answers the capture id, and rejects when the
 * capture cannot be kept; `removeCapture` answers whether it was removed. The same object at each
 * render.
 */
export function useCaptureActions(): Pick<SyncEngine, 'capture' | 'removeCapture'> & HeardEngine {
  return useEngine();
}

/** The captures to send, in their order, read again at each change the engine tells (D6). */
export function useCapturesToSend(): CopyQuery<CaptureToSend[]> {
  const engine = useEngine();
  return useCopyQuery(['captures'], engine.capturesToSend);
}
