import { createContext, useCallback, useContext } from 'react';

import type { SeaLook } from '@/ui/art/water';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { useScreenReader } from '@/ui/useScreenReader';

/** Opens the review; or calls `abandon`, when another screen came meanwhile and it does not. */
export type Go = (abandon: () => void) => void;

/** What the review asks and tells the sea it opens under. */
export type Opening = {
  /** Whether the sea hides the whole screen now. */
  covers: () => boolean;
  /** iOS shows the review. `answered`: with more than its wait, and the sea has nothing left to hide. */
  shown: (answered: boolean) => void;
  /** Calls back once, as the sea starts to fall; gives what calls it off. */
  onFall: (surface: () => void) => () => void;
};

export const OpenContext = createContext<(look: SeaLook, go: Go, plainly: boolean) => void>(
  (_look, go) => go(() => undefined),
);
export const OpeningContext = createContext<Opening>({
  covers: () => false,
  shown: () => undefined,
  onFall: () => () => undefined,
});

/**
 * Opens the review under the sea that rises, in the colours of `look`. At once, without any sea, with
 * reduced motion or VoiceOver, and while a former sea still falls. Nothing while one rises or covers: the
 * review opens once (rising-sea design D5, D7).
 */
export function useOpenReview(): (look: SeaLook, go: Go) => void {
  const open = useContext(OpenContext);
  const reducedMotion = useReducedMotion();
  const spoken = useScreenReader();
  const plainly = reducedMotion || spoken;
  return useCallback((look, go) => open(look, go, plainly), [open, plainly]);
}

/** The same object at each drawing: the review alone reads it (`useUnderSea`, `ReviewDeck`). */
export const useOpening = (): Opening => useContext(OpeningContext);
