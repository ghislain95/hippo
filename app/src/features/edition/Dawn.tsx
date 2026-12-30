import { useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';
import Animated from 'react-native-reanimated';

import { NO_BREAK_SPACE } from '@/features/library/itemText';
import type { PastMorning } from '@/features/offline/useEditions';
import { DECORATION } from '@/ui/art/decoration';
import { ON_WATER } from '@/ui/art/water';
import { Wave, WAVE, waveUnit } from '@/ui/art/Wave';
import { useEntranceName } from '@/ui/motion/EntranceScope';
import { Landing } from '@/ui/motion/Landing';
import { sunriseOf } from '@/ui/motion/movements';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';
import { useReducedMotion } from '@/ui/useReducedMotion';
import { ZoomLink } from '@/ui/ZoomLink';

import { dawnLook } from './dawnLook';
import { dawnDate, dawnText } from './texts';

/** The least height of a dawn, and its corners, rounder than those of a card: a drawing, not a surface. */
const CARD = { height: 168, corner: 24 };
/** Its size, where it is from the right, and how far under its place it rises from, in points. */
const SUN = { size: 64, right: 44, below: 70 };
/** How far the sky goes on behind the water: past the hollows of its swell. */
const UNDER = 24;
/** The most a title takes at the standard text sizes. */
const TITLE_LINES = 2;
/** Such a title and the number of events: all the waters are as high, whatever is written on them. */
const WRITTEN = 56;

type Props = {
  morning: PastMorning;
  /** Its place among those that come in together. */
  order: number;
  /** What `useAmbient` answers for all the dawns of the screen. */
  moves: boolean;
};

/**
 * A previous morning (RG-124, bare-screens design D6): its date on a sky of its own, its main event and
 * how many there were on the water, and a sun that says the same to the eye. One button, from which the
 * edition grows, and which settles once it is back. The card grows with its text.
 */
export function Dawn({ morning: { date, events, read, title }, order, moves }: Props) {
  const { scheme, spacing } = useTheme();
  const window = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const unit = waveUnit(window);
  const { sky, sun, over, water, sea, wave } = dawnLook(date, events, read, scheme);
  const { label, day } = dawnDate(date);
  const count = dawnText(events, read);
  // Not a style function: the link drops it (ui/ZoomLink), so the pressed state is kept here.
  const [pressed, setPressed] = useState(false);
  const card = useRef<ViewInstance>(null);

  return (
    <Landing card={card} radius={CARD.corner}>
      <ZoomLink href={{ pathname: '/editions/[date]', params: { date } }}>
        <Pressable
          ref={card}
          testID="past-morning"
          // `role`, not `accessibilityRole`: the link passes `role="link"`, which would win over it.
          role="button"
          accessibilityLabel={[label, title, count]
            .filter((part) => part !== null)
            .join(', ')
            .replaceAll(NO_BREAK_SPACE, ' ')}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          raised="card"
          style={StyleSheet.flatten([
            styles.card,
            {
              minHeight: CARD.height,
              borderRadius: CARD.corner,
              // iOS goes on with it under the card while its edition goes back into it.
              backgroundColor: water,
              opacity: pressed ? 0.8 : 1,
            },
          ])}
        >
          <View
            testID="dawn-sky"
            style={[
              styles.sky,
              {
                marginBottom: -UNDER,
                paddingTop: spacing.md,
                paddingLeft: spacing.lg,
                // The date is never written on the sun: at its left, or over it at the largest sizes.
                paddingRight: large ? spacing.lg : SUN.right + SUN.size + spacing.sm,
                paddingBottom: UNDER + (large ? SUN.size + spacing.sm : WAVE.line * unit),
                backgroundColor: sky,
              },
            ]}
          >
            <Sun colour={sun} over={over} order={order} />
            <Title size={large ? 'subheading' : 'heading'} style={{ color: sea.written }}>
              {day}
            </Title>
          </View>
          <View
            testID="dawn-water"
            style={{
              // Under the lines of the swell, which would cross the text.
              paddingTop: (WAVE.foot - WAVE.line) * unit,
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.md,
            }}
          >
            <View style={[styles.wave, { top: -WAVE.line * unit }]}>
              <Wave sea={wave} look={sea} moves={moves} testID="dawn-wave" />
            </View>
            <View
              style={[
                styles.written,
                { gap: spacing.xxs, minHeight: large ? 0 : WRITTEN * window.fontScale },
              ]}
            >
              {title === null ? null : (
                <ThemedText
                  size="callout"
                  weight="semibold"
                  numberOfLines={large ? undefined : TITLE_LINES}
                  style={styles.onWater}
                >
                  {title}
                </ThemedText>
              )}
              <ThemedText size="callout" style={styles.onWater}>
                {count}
              </ThemedText>
            </View>
          </View>
        </Pressable>
      </ZoomLink>
    </Landing>
  );
}

/** It rises with its card, when the screen is first drawn, and stays; behind the water, drawn after it. */
function Sun({ colour, over, order }: { colour: string; over: number; order: number }) {
  const name = useEntranceName();
  const reducedMotion = useReducedMotion();
  // Decided once, as an `Entrance`'s: another one given later would play again.
  const [rises] = useState(() =>
    name === null || reducedMotion ? null : sunriseOf(SUN.below, order),
  );
  return (
    <Animated.View
      {...DECORATION}
      testID="dawn-sun"
      style={[styles.sun, { bottom: UNDER + over - SUN.size, backgroundColor: colour }, rises]}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
  },
  sky: {
    // The room the text of the water leaves.
    flexGrow: 1,
  },
  sun: {
    position: 'absolute',
    right: SUN.right,
    width: SUN.size,
    height: SUN.size,
    borderRadius: SUN.size / 2,
  },
  wave: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  written: {
    justifyContent: 'flex-end',
  },
  onWater: {
    color: ON_WATER,
  },
});
