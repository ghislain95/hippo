import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { Swell } from '@/ui/motion/Swell';
import { ThemedText } from '@/ui/ThemedText';
import type { TextColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

type Props = {
  icon: IconName;
  /** Short: it has the width of its column, and goes to a second line rather than being cut. */
  word: string;
  colour: TextColorName;
  /** It is done, and a touch undoes it: its word, its icon and its colour show it too. */
  done: boolean;
  /** What VoiceOver reads, then what it says of a touch: what it does, or why it cannot. */
  label: string;
  hint: string | undefined;
  /** How many times it was done here: its icon swells when this grows. */
  count: number;
  onPress: () => void;
};

/**
 * One of the actions that share the `Glass` of a `FloatingBar`, in columns of the same width: its icon
 * over its word (news-cards design D7). One that cannot be done is muted by its colour and still takes
 * the touch, to say why. It alone answers the finger, not the glass; with reduced motion, what is drawn
 * in it is paler.
 */
export function BarAction({ icon, word, colour, done, label, hint, count, onPress }: Props) {
  const { sizes, spacing } = useTheme();
  const reducedMotion = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected: done }}
      onPress={onPress}
      drop={null}
      style={[styles.column, { minHeight: sizes.target }]}
    >
      {({ pressed }) => (
        <View
          testID="bar-action-content"
          // No room at its sides: the longest word would go to a second line sooner.
          style={[
            styles.content,
            {
              gap: spacing.xxs,
              paddingVertical: spacing.sm,
              opacity: pressed && reducedMotion ? 0.6 : 1,
            },
          ]}
        >
          <Swell testID="bar-action-icon" count={count} wait={0}>
            <Icon name={icon} size="subheading" color={colour} />
          </Swell>
          <ThemedText size="caption" weight="semibold" color={colour} style={styles.word}>
            {word}
          </ThemedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // From the top: the icons are on one line, and the words start at the same height, whatever their
  // number of lines.
  column: {
    flexBasis: 0,
    flexGrow: 1,
    flexShrink: 1,
  },
  content: {
    alignItems: 'center',
  },
  word: {
    textAlign: 'center',
  },
});
