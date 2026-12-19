import { useGestures, type EditionGestures } from '@/features/offline/useGestures';

/**
 * The swipe setting Réglages shows (RG-134): the copy's, the defaults while it holds none; null
 * until it is read, so that the defaults never flash before the setting held; `unknown` when the
 * copy cannot be read, where no side may be changed: a choice sends both sides, and the other one
 * would overwrite the setting of the server with a value the iPhone does not know.
 */
export function useShownGestures(): EditionGestures | null | 'unknown' {
  const held = useGestures();
  if (held.value !== undefined) {
    return held.value;
  }
  return held.unavailable ? 'unknown' : null;
}
