import type { Ref } from 'react';
import { StyleSheet, useWindowDimensions, View, type TextInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { INK_LINE, InkLine } from '@/ui/art/InkLine';
import { Wave, WAVE, waveUnit, type Sea } from '@/ui/art/Wave';
import { EDITION_SEA, ON_WATER } from '@/ui/art/water';
import { Button } from '@/ui/Button';
import { useComingIn } from '@/ui/motion/Reveal';
import { useTide, type ScrollDistance } from '@/ui/motion/scroll';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import { editionTexts } from './texts';

/**
 * Where each sea is at its place, down from the top of the end at the size of its drawing, and how far
 * under it when the end comes into view, in points: the ones behind then come out from behind the nearest.
 */
const SEAS: { sea: Sea; top: number; low: number }[] = [
  { sea: 'far', top: 0, low: 40 },
  { sea: 'middle', top: 20, low: 28 },
  { sea: 'near', top: 40, low: 16 },
];
const NEAREST = SEAS.at(-1)!;

type Props = {
  /** What it says, and what comes next. */
  end: string;
  next: string | null;
  /** « J'ai terminé », of an edition to read. */
  onFinish?: () => void;
  /** What it says. */
  ref?: Ref<TextInstance>;
};

/**
 * The end of an edition (RG-122, news-cards design D13, D15), over a sea that rises as the page is scrolled
 * to it, from one edge of the screen to the other. Its words do not move, and start under the lowest place
 * of the nearest wave: they are on water wherever the page stops. Nothing else moves there, for something
 * is already alive on the page; no mascot either.
 */
export function EditionEnd({ end, next, onFinish, ref }: Props) {
  const { spacing } = useTheme();
  const window = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const { into, onLayout } = useComingIn();
  const unit = waveUnit(window);
  return (
    <View
      testID="edition-end"
      onLayout={onLayout}
      // The page compares what it holds at each image: this keeps its content to itself.
      collapsable={false}
      style={[
        styles.end,
        {
          gap: spacing.xs,
          marginHorizontal: -spacing.lg,
          paddingHorizontal: spacing.lg,
          paddingTop: (NEAREST.top + WAVE.foot) * unit + NEAREST.low + spacing.sm,
          paddingBottom: (window.width * INK_LINE.height) / INK_LINE.width,
        },
      ]}
    >
      {SEAS.map(({ sea, top, low }) => (
        <Tide key={sea} sea={sea} top={top * unit} low={low} into={into} />
      ))}
      <Title ref={ref} size={large ? 'subheading' : 'heading'} style={styles.written}>
        {end}
      </Title>
      {next === null ? null : (
        <ThemedText size="callout" style={styles.written}>
          {next}
        </ThemedText>
      )}
      {onFinish === undefined ? null : (
        <Button label={editionTexts.done} onPress={onFinish} ground="dark" />
      )}
      <InkLine />
    </View>
  );
}

/** One sea, down to the bottom of the end. */
function Tide({ sea, top, low, into }: (typeof SEAS)[number] & { into: ScrollDistance | null }) {
  const { scheme } = useTheme();
  return (
    <Animated.View testID={`end-${sea}`} style={[styles.sea, { top }, useTide(into, low)]}>
      <Wave sea={sea} look={EDITION_SEA[scheme]} moves={false} testID={`end-${sea}-wave`} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  end: {
    overflow: 'hidden',
  },
  sea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  written: {
    color: ON_WATER,
    textAlign: 'center',
  },
});
