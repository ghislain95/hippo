import { useEffect, useState } from 'react';

import { MascotPeek } from '@/ui/art/MascotPeek';
import { PEEK_MS } from '@/ui/motion/movements';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { Live } from './live';

type Props = {
  /** Whether the user has reached the end of the fiche: told once a fiche (`useReadingPosition`). */
  ended: Live<boolean>;
  /** The height of the bar that floats over the bottom of the fiche; 0 without one. */
  over: number;
};

/**
 * The mascot that looks over the bar when the end of a fiche is reached, then leaves nothing behind
 * (living-fiche design D8); over the lower edge of the screen without a bar. Drawn again alone, and only
 * then. Neither with reduced motion nor at the accessibility text sizes, whose text needs the room.
 */
export function FichePeek({ ended, over }: Props) {
  const inset = useBottomInset();
  const reducedMotion = useReducedMotion();
  const large = useAccessibilityTextSize();
  const comes = !reducedMotion && !large;
  const [peeks, setPeeks] = useState(false);
  useEffect(() => ended.subscribe(() => setPeeks(comes && ended.get())), [ended, comes]);
  useEffect(() => {
    if (!peeks) {
      return undefined;
    }
    const gone = setTimeout(() => setPeeks(false), PEEK_MS);
    return () => clearTimeout(gone);
  }, [peeks]);
  return peeks ? <MascotPeek bottom={over === 0 ? 0 : inset + over} /> : null;
}
