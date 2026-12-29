import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { entranceOf, transitionOf } from '@/ui/motion/movements';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { passageTexts } from './texts';

/** The room « Modifié par toi » takes under a text, in points. */
const LINE = 32;

type Props = {
  /** « Ajouté par toi »: Hippo had written nothing there. */
  added?: boolean;
  /** Its text is lifted: what goes with it would be cut under its actions. */
  away?: boolean;
  /** The words have just been kept. */
  arrives: boolean;
  onPress: () => void;
};

/**
 * « Modifié par toi », under the title or a passage: a touch lifts it, with what Hippo had written and
 * « Remettre » beside it (item-title design D7). Nothing unfolds in the fiche: what is under it would be
 * pushed at once.
 */
export function ByYou({ added = false, away = false, arrives, onPress }: Props) {
  const { sizes } = useTheme();
  const reducedMotion = useReducedMotion();
  // Made once: given again, it would play again.
  const [entering] = useState(() => (arrives ? entranceOf('content', 0, reducedMotion) : null));
  const text = added ? passageTexts.addedByYou : passageTexts.byYou;
  return (
    <Animated.View style={entering}>
      <Animated.View style={[{ opacity: away ? 0 : 1 }, fading]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text}
          accessibilityHint={added ? undefined : passageTexts.byYouHint}
          onPress={onPress}
          style={({ pressed }) => [
            styles.mark,
            // A whole target, in the room of a line: what is around it is no closer.
            {
              minHeight: sizes.target,
              marginVertical: (LINE - sizes.target) / 2,
              opacity: pressed ? 0.6 : 1,
            },
          ]}
        >
          <ThemedText size="caption" weight="semibold" color="accent">
            {text}
          </ThemedText>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const fading = transitionOf('press', 'opacity');

const styles = StyleSheet.create({
  mark: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
});
