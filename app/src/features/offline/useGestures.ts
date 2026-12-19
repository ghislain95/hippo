import { useContext } from 'react';

import { heldGestures, type EditionGestures } from '@/features/offline/gestures';
import type { SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

export {
  DEFAULT_GESTURES,
  type EditionGestureAction,
  type EditionGestures,
} from '@/features/offline/gestures';

/**
 * The swipe setting of the editions as the copy holds it (RG-134, edition-redesign design D13): the
 * last one the server answered, the defaults (`read` on the right, `dismiss` on the left) without
 * any. Read only: Réglages changes it online, then `useKeepGestures`.
 */
export function useGestures(): CopyQuery<EditionGestures> {
  return useCopyQuery(['gestures'], heldGestures);
}

/**
 * Keeps in the copy the setting the server answered to Réglages, and tells the screens; never
 * queued. Rejects when the copy is unavailable. The same function at each render.
 */
export function useKeepGestures(): SyncEngine['keepGestures'] {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The swipe setting is kept inside SyncProvider only');
  }
  return engine.keepGestures;
}
