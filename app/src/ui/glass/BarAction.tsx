import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { Swell } from '@/ui/motion/Swell';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import type { TextColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

type Props = {
  icon: IconName;
  /** Short: it has the width of its column, and goes to a second line rather than being cut, unless `oneLine`. */
  word: string;
  /**
   * Its word stays on one line, off the sides of the glass: where the bar is short of room, at a large text
   * size, the words of the actions side by side get smaller, all by about as much. For words that are not cut in two.
   */
  oneLine?: boolean;
  colour: TextColorName;
  /**
   * It is done, and a touch undoes it: its word, its icon and its colour show it too. Absent for what is never
   * done nor undone.
   */
  done?: boolean;
  /** What VoiceOver reads, its word by default, then what it says of a touch: what it does, or why it cannot. */
  label?: string;
  hint?: string;
  /** How many times it was done here: its icon swells when this grows. */
  count?: number;
  onPress: () => void;
};

/**
 * One of the actions that share the `Glass` of a `FloatingBar`, in columns of the same width, or as wide
 * as their words with `oneLine`: its icon over its word (news-cards design D7). One that cannot be done
 * is muted by its colour and still takes the touch, to say why. It alone answers the finger, not the
 * glass; with reduced motion, what is drawn in it is paler.
 */
export function BarAction({
  icon,
  word,
  oneLine = false,
  colour,
  done,
  label = word,
  hint,
  count = 0,
  onPress,
}: Props) {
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
      style={[
        styles.column,
        { minHeight: sizes.target },
        oneLine && [styles.asItsWord, { paddingHorizontal: spacing.xs }],
      ]}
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
            <Turned face={`${icon} ${colour}`} style={styles.middle}>
              <Icon name={icon} size="subheading" color={colour} />
            </Turned>
          </Swell>
          <Turned face={`${word} ${colour}`} style={styles.middle}>
            <ThemedText
              size="caption"
              weight="semibold"
              color={colour}
              {...(oneLine
                ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7 }
                : null)}
              style={styles.word}
            >
              {word}
            </ThemedText>
          </Turned>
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
  // From the width of its word: what is missing is taken from each in proportion.
  asItsWord: {
    flexBasis: 'auto',
  },
  content: {
    alignItems: 'center',
  },
  // One that gives its place, of another width, goes from the same middle.
  middle: {
    alignItems: 'center',
  },
  word: {
    textAlign: 'center',
  },
});
