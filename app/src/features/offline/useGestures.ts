import { useContext } from 'react';

import { heldGestures, type GestureKind, type Gestures } from '@/features/offline/gestures';
import type { SyncEngine } from '@/features/offline/sync';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';
import { SyncContext } from '@/features/offline/useSyncState';

export {
  DEFAULT_GESTURES,
  type EditionGestureAction,
  type EditionGestures,
  type GestureAction,
  type GestureKind,
  type Gestures,
  type ItemGestureAction,
  type ItemGestures,
} from '@/features/offline/gestures';

/**
 * A swipe setting as the copy holds it (RG-134, RG-135; edition-redesign design D13,
 * reading-gestures design D4): the last one the server answered, the defaults without any (for the
 * edition, `read` on the right and `dismiss` on the left; for « À lire », `read` and `pin`). Read
 * only: Réglages changes it online, then `useKeepGestures`.
 */
export function useGestures<K extends GestureKind>(kind: K): CopyQuery<Gestures<K>> {
  return useCopyQuery(['gestures', kind], (db) => heldGestures(db, kind));
}

/**
 * Keeps in the copy a setting the server answered to Réglages, and tells the screens; never queued.
 * Rejects when the copy is unavailable. The same function at each render.
 */
export function useKeepGestures(): SyncEngine['keepGestures'] {
  const engine = useContext(SyncContext);
  if (engine === null) {
    throw new Error('The swipe setting is kept inside SyncProvider only');
  }
  return engine.keepGestures;
}
