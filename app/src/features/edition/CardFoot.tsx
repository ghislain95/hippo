import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { INK_LINE, InkLine } from '@/ui/art/InkLine';
import { Mascot } from '@/ui/art/Mascot';
import { useAmbient } from '@/ui/art/useAmbient';
import { EDITION_SEA } from '@/ui/art/water';
import { Wave, WAVE, waveUnit } from '@/ui/art/Wave';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useCardDive } from '@/ui/motion/useCardPlace';
import { useTheme } from '@/ui/theme/useTheme';

/** The mascot, in points: what is out of the water, its tail behind the wave, and the room it sways in. */
const MASCOT = { over: 104, tail: 28, room: 8, right: 22 };

type Props = {
  /** How far its card is from being in front (`useCardPlace`). */
  away: ScrollDistance;
  /** How far its card is scrolled (`useFollowedScroll`). */
  position: ScrollDistance;
  /** Its card is the one in front: it alone moves by itself. */
  inFront: boolean;
};

/**
 * The foot of the card of an event (news-cards design D11, D13), under all that is written on it: a low
 * wave from one edge to the other, and the mascot that reads behind it. It goes under the water as its
 * card leaves. Not at the accessibility text sizes: the caller leaves it out.
 */
export function CardFoot({ away, position, inFront }: Props) {
  const { scheme, spacing } = useTheme();
  const window = useWindowDimensions();
  const { moves, ref, onLayout } = useAmbient({ scroll: position, covered: !inFront });
  const unit = waveUnit(window);
  const water = MASCOT.room + MASCOT.over - WAVE.line * unit;
  const depth = WAVE.foot * unit + (window.width * INK_LINE.height) / INK_LINE.width;
  const tall = MASCOT.over + MASCOT.tail;
  return (
    <View
      {...DECORATION}
      ref={ref}
      onLayout={onLayout}
      testID="card-foot"
      style={[styles.foot, { height: water + depth, marginHorizontal: -spacing.lg }]}
    >
      <Animated.View
        testID="card-mascot"
        style={[
          styles.mascot,
          { top: MASCOT.room, right: MASCOT.right },
          // Out by the lower edge, not only behind the wave, which lets it show a little.
          useCardDive(away, water + depth),
        ]}
      >
        <Mascot pose="reading" height={tall} moves={moves} />
      </Animated.View>
      <View style={[styles.sea, { top: water }]}>
        <Wave sea="near" look={EDITION_SEA[scheme]} moves={moves} testID="foot-wave" />
      </View>
      <InkLine below="surface" />
    </View>
  );
}

const styles = StyleSheet.create({
  foot: {
    // At the bottom of a card that is not full.
    marginTop: 'auto',
    overflow: 'hidden',
  },
  mascot: {
    position: 'absolute',
  },
  sea: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
