import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { InkPlace } from '@/features/fiche/FichePeek';
import { createLive, useLive, type Live } from '@/features/fiche/live';
import { passageTexts } from '@/features/fiche/texts';
import { MascotPeek } from '@/ui/art/MascotPeek';
import { useAmbient } from '@/ui/art/useAmbient';
import { BarButton } from '@/ui/glass/BarButton';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { useFloatingBottom } from '@/ui/glass/measures';
import { Slide } from '@/ui/motion/Slide';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { aboveKeyboard } from './place';

/** Where « C'est bon » is, from the left of its bar: what the mascot comes from behind. */
export type KeepPlace = Live<InkPlace | null>;
export const createKeepPlace = (): KeepPlace => createLive<InkPlace | null>(null);

type WithKeyboardProps = { risen: SharedValue<number>; testID: string; children: ReactNode };

/** What floats at the bottom of the screen and stays right above the keyboard, all along its way. */
function WithKeyboard({ risen, testID, children }: WithKeyboardProps) {
  const { spacing } = useTheme();
  const bottom = useFloatingBottom();
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateY: 0 - aboveKeyboard(risen.get(), bottom, spacing.sm) }],
  }));
  return (
    <Animated.View testID={testID} pointerEvents="box-none" style={[styles.whole, moved]}>
      {children}
    </Animated.View>
  );
}

type Props = {
  risen: SharedValue<number>;
  /** It leaves: what floats over the fiche comes back. */
  gone: boolean;
  canKeep: boolean;
  onCancel: () => void;
  onKeep: () => void;
  onHeight: (height: number) => void;
  keepPlace: KeepPlace;
};

/**
 * « Annuler » and « C'est bon », in the place of what floats over the fiche, then right above the keyboard
 * (item-title design D6).
 */
export function EditBar({ risen, gone, canKeep, onCancel, onKeep, onHeight, keepPlace }: Props) {
  // Beside each other, their words would be cut in two there, and the text needs the room.
  const wordless = useAccessibilityTextSize();
  return (
    <WithKeyboard risen={risen} testID="edit-bar-keyboard">
      <FloatingBar testID="edit-bar" gone={gone} onHeight={onHeight}>
        <BarButton
          even
          wordless={wordless}
          kind="glass"
          icon="xmark"
          label={passageTexts.cancel}
          onPress={onCancel}
        />
        <BarButton
          even
          wordless={wordless}
          kind="ink"
          icon="checkmark"
          label={passageTexts.keep}
          disabled={!canKeep}
          onPress={onKeep}
          onLayout={({ nativeEvent: { layout } }) =>
            keepPlace.set({ middle: layout.x + layout.width / 2, height: layout.height })
          }
        />
      </FloatingBar>
    </WithKeyboard>
  );
}

type MascotProps = {
  risen: SharedValue<number>;
  /** It leaves with the bar. */
  gone: boolean;
  /** The words are kept: it jumps. */
  jumps: boolean;
  /** The height of the bar, as it tells it. */
  over: number;
  keepPlace: KeepPlace;
  /** Another mascot is still there: it waits for it to be gone. */
  waits: Live<boolean>;
};

/**
 * The mascot that looks over « C'est bon » while one writes, and jumps once the words are kept (item-title
 * design D8). Under the card, which it never hides a word of. The caller leaves it out with reduced motion and
 * at the accessibility text sizes.
 */
export function EditMascot({ risen, gone, jumps, over, keepPlace, waits }: MascotProps) {
  const { spacing } = useTheme();
  const inset = useBottomInset();
  const hides = useLive(keepPlace);
  const { moves } = useAmbient();
  if (useLive(waits) || hides === null) {
    return null;
  }
  return (
    <WithKeyboard risen={risen} testID="edit-mascot">
      <Slide
        testID="edit-mascot-way"
        // As far as the bar that hides where it is cut (`FloatingBar`).
        down={gone ? inset + over + spacing.lg : 0}
        pointerEvents="none"
        style={styles.whole}
      >
        <MascotPeek
          bottom={inset + over}
          middle={spacing.lg + hides.middle}
          sunk={hides.height / 2}
          place={gone ? 'under' : jumps ? 'jumps' : 'watches'}
          moves={moves}
        />
      </Slide>
    </WithKeyboard>
  );
}

const styles = StyleSheet.create({
  whole: {
    ...StyleSheet.absoluteFill,
  },
});
