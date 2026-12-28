import { useCallback, useEffect, useRef, useState } from 'react';

import { PEEK_JUMP_MS, PEEK_UNDER_MS, type PeekPlace } from '@/ui/motion/movements';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { createLive, type Live } from './live';
import type { ReadingPosition } from './useReadingPosition';

export type Peek = {
  /** Where the mascot of the end of the fiche is; null while it has not come. */
  place: Live<PeekPlace | null>;
  /** Whether it is behind the button in ink, or on its way under: the button must hide it until then. */
  behind: Live<boolean>;
  /** Makes it jump, if it is there: resolves once it did. Null when nothing is to be waited for. */
  jump: () => Promise<void> | null;
};

/**
 * Where the mascot is at the end of a fiche (fiche-end design D5, RG-162): it greets the first time the end
 * is reached by reading, stays as long as the end is shown, goes under above it, and comes back without its
 * greeting. Another analysis starts again. Neither with reduced motion nor at the accessibility text sizes,
 * whose text needs the room. `away`: what it comes from behind has left, and another mascot may come: it
 * goes under, then is gone, and comes back with its button. Not a state: the fiche is not drawn again for it.
 */
export function usePeek(
  { ended, atEnd }: Pick<ReadingPosition, 'ended' | 'atEnd'>,
  away: boolean,
): Peek {
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
  const comes = !reducedMotion && !large;
  const [place] = useState(() => createLive<PeekPlace | null>(null));
  const [behind] = useState(() => createLive(false));
  const greeted = useRef(false);
  /** Not a dependency: what makes it jump would be another function, and the fiche drawn again for it. */
  const isAway = useRef(away);

  useEffect(() => {
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const forget = place.subscribe(() => {
      clearTimeout(leaving);
      if (place.get() === 'under') {
        leaving = setTimeout(() => {
          behind.set(false);
          if (isAway.current) {
            place.set(null);
          }
        }, PEEK_UNDER_MS);
      } else {
        behind.set(place.get() !== null);
      }
    });
    return () => {
      clearTimeout(leaving);
      forget();
    };
  }, [behind, place]);

  const follow = useCallback(() => {
    const now = place.get();
    if (!comes) {
      place.set(null);
    } else if (isAway.current) {
      place.set(now === null ? null : 'under');
    } else if (now === 'jumps') {
      // Until it is over.
    } else if (!ended.get()) {
      greeted.current = false;
      place.set(now === null ? null : 'under');
    } else if (!atEnd.get()) {
      place.set(now === null ? null : 'under');
    } else if (now === null || now === 'under') {
      place.set(greeted.current ? 'watches' : 'greets');
      greeted.current = true;
    }
  }, [atEnd, comes, ended, place]);

  useEffect(() => {
    follow();
    const forget = [ended.subscribe(follow), atEnd.subscribe(follow)];
    return () => forget.forEach((stop) => stop());
  }, [follow, ended, atEnd]);

  useEffect(() => {
    isAway.current = away;
    follow();
  }, [away, follow]);

  const jump = useCallback(() => {
    const now = place.get();
    if (now !== 'greets' && now !== 'watches') {
      return null;
    }
    place.set('jumps');
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        if (place.get() === 'jumps') {
          // Its jump ends there; the fiche may stay, a sheet being over it.
          place.set('watches');
          follow();
        }
        resolve();
      }, PEEK_JUMP_MS);
    });
  }, [follow, place]);

  return { place, behind, jump };
}
