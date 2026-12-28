import { StyleSheet } from 'react-native';

import { MascotPeek } from '@/ui/art/MascotPeek';
import { useAmbient } from '@/ui/art/useAmbient';
import { Slide } from '@/ui/motion/Slide';
import { useBottomInset } from '@/ui/tabBar';
import { useTheme } from '@/ui/theme/useTheme';

import { useLive, type Live } from './live';
import type { Peek } from './usePeek';

/** The button in ink of what floats at the bottom of the fiche: its middle, from the left of its bar. */
export type InkPlace = { middle: number; height: number };

type Props = Pick<Peek, 'place' | 'behind'> & {
  /** The height of what floats over the bottom of the fiche. */
  over: number;
  /** What it comes from behind; null until iOS has laid it out. */
  ink: Live<InkPlace | null>;
  /** Its bar has left (`FloatingBar`): it goes down with it. */
  gone: boolean;
};

/**
 * The mascot that looks over the bar at the end of a fiche, and stays there (living-fiche design D8,
 * fiche-end design D5): from behind the button in ink, which hides where it is cut, halfway up. Drawn
 * again alone, when it goes somewhere else. It bobs and blinks for a minute at most, each time it comes,
 * and until it is out of sight: its bob taken away on its way, it would jump.
 */
export function FichePeek({ place, behind, over, ink, gone }: Props) {
  const { spacing } = useTheme();
  const inset = useBottomInset();
  const now = useLive(place);
  const hides = useLive(ink);
  const { moves } = useAmbient({ covered: !useLive(behind) });
  return now === null || hides === null ? null : (
    <Slide
      testID="fiche-peek"
      down={gone ? inset + over + spacing.lg : 0}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      <MascotPeek
        bottom={inset + over}
        // Its bar is this far from the side of the screen (`FloatingBar`).
        middle={spacing.lg + hides.middle}
        sunk={hides.height / 2}
        place={now}
        moves={moves}
      />
    </Slide>
  );
}
