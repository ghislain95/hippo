import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated';

import { BarAction } from '@/ui/glass/BarAction';
import { Glass } from '@/ui/glass/Glass';
import { isShown, passageTexts } from '@/features/fiche/texts';
import { Icon, type IconName } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { outOf, transitionOf, whenOf } from '@/ui/motion/movements';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { besideOf } from './place';

export type PassageAction = { key: string; icon: IconName; word: string; onPress: () => void };

type Props = {
  actions: readonly PassageAction[];
  /** What Hippo had written there: read over the actions. */
  former: { title: string; note?: string | null; text: string } | null;
  /** « Remettre » beside those words; null when it is one of the actions, or without them. */
  onPutBack?: (() => void) | null;
  /** The card they are for, once lifted: its top and its bottom on the screen. */
  card: { top: number; bottom: number };
  /** Where they may be. */
  room: { top: number; bottom: number };
  /** The card goes back, or is a field: they go back into its edge. */
  gone: boolean;
  /** The field is there: nothing is left of them, not even what a held screen would keep. */
  cleared: boolean;
};

/** The corners of the glass under words of several lines. */
const CORNER = 26;
/** One action alone is no wider than a thumb reaches. */
const LEAST = 148;

/** How many of them a row holds: four words, or two at the accessibility text sizes. */
const MOST_IN_A_ROW = { usual: 4, large: 2 };

/** The same in rows, each about as long as the others. */
function rowsOf<T>(actions: readonly T[], most: number): T[][] {
  const rows = Math.max(Math.ceil(actions.length / most), 1);
  const size = Math.ceil(actions.length / rows);
  return Array.from({ length: rows }, (_, row) => actions.slice(row * size, (row + 1) * size));
}

/** How high they are, before iOS says so: which side of the card has the room is known at once. */
function useKnownHeight(
  former: Props['former'],
  rows: number,
  heading: number,
): { row: number; whole: number } {
  const { sizes, spacing, textSizes } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const words = 1.3 * textSizes.caption * fontScale;
  const row =
    rows *
    Math.ceil(
      Math.max(
        sizes.target,
        textSizes.subheading * fontScale + words + 2 * spacing.sm + spacing.xxs,
      ),
    );
  if (former === null) {
    return { row, whole: row };
  }
  const size = textSizes.callout * fontScale;
  // Half as wide as high, or about.
  const lines = Math.ceil((former.text.length * size * 0.5) / (width - 4 * spacing.lg));
  const captions = (heading === 0 ? words : heading) + (former.note ? words : 0);
  return { row, whole: Math.ceil(row + captions + 1.4 * size * lines + spacing.lg) };
}

/**
 * What can be done with a passage that is lifted, and what Hippo had written there (item-title design D6,
 * D7): one piece of glass, under its card, or above it when there is no room. It comes out of the edge of the
 * card and goes back into it, by its size alone: iOS draws no glass under an opacity. At once with reduced
 * motion.
 */
export function PassageActions({
  actions,
  former,
  onPutBack = null,
  card,
  room,
  gone,
  cleared,
}: Props) {
  const { sizes, spacing, textSizes } = useTheme();
  const { height: screen, fontScale } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const { usual, large } = MOST_IN_A_ROW;
  const rows = rowsOf(actions, useAccessibilityTextSize() ? large : usual);
  // « Remettre » is a whole target: the words come up in the room left under it, and stay near their title.
  const under = Math.max((sizes.target - 1.3 * textSizes.callout * fontScale) / 2 - spacing.xs, 0);
  const heading = onPutBack === null ? 0 : sizes.target - under;
  const { row, whole } = useKnownHeight(former, rows.length, heading);
  // One alone is as wide as its word, and round.
  const isPill = former === null && actions.length === 1;
  // Made once: given again, it would play again.
  const [coming, setComing] = useState<CSSAnimationProperties | null>(outOf);
  if (reducedMotion && coming !== null) {
    // For good, as `Rise`: the end of the setting brings nothing out again.
    setComing(null);
  }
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
  if (back || cleared || (gone && reducedMotion)) {
    return null;
  }
  const title = (
    // The words under it say it for VoiceOver.
    <ThemedText accessible={false} size="caption" weight="semibold" color="textMuted">
      {former?.title}
    </ThemedText>
  );
  return (
    <Animated.View
      testID="passage-actions"
      pointerEvents={gone ? 'none' : 'box-none'}
      style={[
        styles.place,
        { left: spacing.lg, right: spacing.lg },
        side === 'under' ? { top: from } : { bottom: screen - from },
        edge,
        coming,
      ]}
    >
      <Animated.View
        testID="passage-actions-way"
        pointerEvents="box-none"
        style={[
          isPill ? styles.alone : null,
          edge,
          { transform: [{ scale: gone ? 0.05 : 1 }] },
          reducedMotion ? null : leaving,
        ]}
      >
        <Glass
          radius={isPill ? row / 2 : CORNER}
          style={{ minWidth: LEAST, paddingHorizontal: spacing.lg }}
        >
          {former === null ? null : (
            <View testID="passage-former">
              {onPutBack === null ? null : (
                <View style={[styles.heading, { columnGap: spacing.md }]}>
                  {title}
                  <Pressable
                    accessibilityRole="button"
                    onPress={onPutBack}
                    drop={null}
                    style={({ pressed }) => [
                      styles.back,
                      {
                        gap: spacing.xs,
                        minHeight: sizes.target,
                        minWidth: sizes.target,
                        opacity: pressed ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Icon name="arrow.uturn.backward" size="callout" color="accent" />
                    <ThemedText size="callout" weight="semibold" color="accent">
                      {passageTexts.putBack}
                    </ThemedText>
                  </Pressable>
                </View>
              )}
              <ScrollView
                testID="passage-former-words"
                alwaysBounceVertical={false}
                style={{
                  maxHeight: Math.max(
                    most - row - heading - (onPutBack === null ? 0 : spacing.md),
                    row,
                  ),
                  ...(onPutBack === null ? null : { marginTop: -under, marginBottom: spacing.md }),
                }}
                contentContainerStyle={onPutBack === null ? { paddingTop: spacing.md } : null}
              >
                <View
                  accessible
                  accessibilityLabel={[former.title, former.note, former.text]
                    .filter((part) => isShown(part))
                    .join(', ')}
                >
                  {onPutBack === null ? title : null}
                  {isShown(former.note) ? (
                    <ThemedText size="caption" color="textMuted">
                      {former.note}
                    </ThemedText>
                  ) : null}
                  <ThemedText size="callout">{former.text}</ThemedText>
                </View>
              </ScrollView>
            </View>
          )}
          {rows.map((inRow, index) => (
            <View key={index} testID="passage-actions-row" style={styles.row}>
              {inRow.map(({ key, ...action }) => (
                <BarAction key={key} {...action} oneLine colour="text" />
              ))}
            </View>
          ))}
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
  // « Remettre » goes under where a line does not hold both.
  // Over the words that come up under it: all of its target answers.
  heading: {
    zIndex: 1,
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  back: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
