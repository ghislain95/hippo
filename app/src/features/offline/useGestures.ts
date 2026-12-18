import { heldGestures, type EditionGestures } from '@/features/offline/gestures';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';

export {
  DEFAULT_GESTURES,
  type EditionGestureAction,
  type EditionGestures,
} from '@/features/offline/gestures';

/**
 * The swipe setting of the editions as the copy holds it (RG-134, edition-redesign design D13): the
 * last one the server answered, the defaults (`read` on the right, `dismiss` on the left) without
 * any. Read only: Réglages changes it online.
 */
export function useGestures(): CopyQuery<EditionGestures> {
  return useCopyQuery(['gestures'], heldGestures);
}
