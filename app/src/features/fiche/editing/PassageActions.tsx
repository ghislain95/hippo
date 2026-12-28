import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { BarAction } from '@/ui/glass/BarAction';
import { Glass } from '@/ui/glass/Glass';
import type { IconName } from '@/ui/Icon';
import { outOf, transitionOf, whenOf } from '@/ui/motion/movements';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { besideOf } from './place';

export type PassageAction = { key: string; icon: IconName; word: string; onPress: () => void };

type Props = {
  actions: readonly PassageAction[];
  /** What Hippo had written there: read over the actions. */
  former: { title: string; text: string } | null;
  /** The card they are for, once lifted: its top and its bottom on the screen. */
  card: { top: number; bottom: number };
  /** Where they may be. */
  room: { top: number; bottom: number };
  /** The card goes back, or is a field: they go back into its edge. */
  gone: boolean;
};

/** The corners of the glass under words of several lines. */
const CORNER = 26;
/** One action alone is no wider than a thumb reaches. */
const LEAST = 148;

/** How high they are, before iOS says so: which side of the card has the room is known at once. */
function useKnownHeight(former: Props['former']): { row: number; whole: number } {
  const { sizes, spacing, textSizes } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const words = 1.3 * textSizes.caption * fontScale;
  const row = Math.ceil(
    Math.max(sizes.target, textSizes.subheading * fontScale + words + 2 * spacing.sm + spacing.xxs),
  );
  if (former === null) {
    return { row, whole: row };
  }
  const size = textSizes.callout * fontScale;
  // Half as wide as high, or about.
  const lines = Math.ceil((former.text.length * size * 0.5) / (width - 4 * spacing.lg));
  return { row, whole: Math.ceil(row + words + 1.4 * size * lines + spacing.lg) };
}

/**
 * What can be done with a passage that is lifted, and what Hippo had written there (item-title design D6,
 * D7): one piece of glass, under its card, or above it when there is no room. It comes out of the edge of the
 * card and goes back into it, by its size alone: iOS draws no glass under an opacity. At once with reduced
 * motion.
 */
export function PassageActions({ actions, former, card, room, gone }: Props) {
  const { spacing } = useTheme();
  const { height: screen } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const { row, whole } = useKnownHeight(former);
  // Made once: given again, it would play again.
  const [coming] = useState(outOf);
  const { side, from, most } = besideOf(card, room, spacing.md, {
    // Under two rows, nothing of what Hippo had written could be read.
    least: former === null ? row : 2 * row,
    whole,
  });
  const edge = { transformOrigin: side === 'under' ? '50% 0%' : '50% 100%' } as const;
  // Back in the edge of the card: its curve ends slowly, and a crumb of it would stay.
  const [back, setBack] = useState(false);
  useEffect(() => {
    if (!gone) {
      return;
    }
    const timer = setTimeout(() => setBack(true), whenOf('press', 0.95));
    return () => clearTimeout(timer);
  }, [gone]);
  if (back || (gone && reducedMotion)) {
    return null;
  }
  return (
    <Animated.View
      testID="passage-actions"
      pointerEvents={gone ? 'none' : 'box-none'}
      style={[
        styles.place,
        { left: spacing.lg, right: spacing.lg },
        side === 'under' ? { top: from } : { bottom: screen - from },
        edge,
        reducedMotion ? null : coming,
      ]}
    >
      <Animated.View
        testID="passage-actions-way"
        pointerEvents="box-none"
        style={[
          former === null ? styles.alone : null,
          edge,
          { transform: [{ scale: gone ? 0.05 : 1 }] },
          reducedMotion ? null : leaving,
        ]}
      >
        <Glass
          radius={former === null ? row / 2 : CORNER}
          style={{ minWidth: LEAST, paddingHorizontal: spacing.lg }}
        >
          {former === null ? null : (
            <ScrollView
              testID="passage-former"
              alwaysBounceVertical={false}
              style={{ maxHeight: Math.max(most - row, row) }}
              contentContainerStyle={{ gap: spacing.xxs, paddingTop: spacing.md }}
            >
              <View accessible accessibilityLabel={`${former.title}, ${former.text}`}>
                <ThemedText size="caption" weight="semibold" color="textMuted">
                  {former.title}
                </ThemedText>
                <ThemedText size="callout">{former.text}</ThemedText>
              </View>
            </ScrollView>
          )}
          <View style={styles.row}>
            {actions.map(({ key, ...action }) => (
              <BarAction key={key} {...action} oneLine colour="text" />
            ))}
          </View>
        </Glass>
      </Animated.View>
    </Animated.View>
  );
}

const leaving = transitionOf('press', 'transform');

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
  },
  alone: {
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
  },
});
