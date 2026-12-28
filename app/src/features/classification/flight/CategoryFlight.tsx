import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';

import { DECORATION } from '@/ui/art/decoration';
import { InkPattern } from '@/ui/art/InkPattern';
import { categoryPattern } from '@/ui/art/patternOf';
import { symbolOf } from '@/ui/categoryIcons';
import { categoryFill } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { landingOf } from '@/ui/motion/movements';
import { useTheme } from '@/ui/theme/useTheme';

import type { LeavingHeader } from './flight';
import type { Frame } from './windowFrame';

type Props = LeavingHeader & {
  /** Null until its place is known. */
  to: Frame | null;
};

/** The curves of the header it copies: a new category has none of its own there (`CardHeader`). */
const CURVES = { ...categoryPattern(0), scale: 1.35 };

/**
 * The header of the card, that shrinks to where the category lives and fades (category-card design D11).
 * Over every native sheet, which only a window overlay of iOS is; that overlay must not be modal, or
 * VoiceOver would find nothing under it.
 */
export function CategoryFlight({ colour, icon, from, to }: Props) {
  const { radius, textSizes } = useTheme();
  const { fill, on, curves } = categoryFill(colour);
  // From the size it has in the header to that of a tile.
  const moves = to === null ? null : landingOf(from, to, textSizes.body / textSizes.heading);
  const place = {
    left: from.x,
    top: from.y,
    width: from.width,
    height: from.height,
  };
  return (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>
      <View {...DECORATION} testID="category-flight" style={StyleSheet.absoluteFill}>
        <Animated.View testID="flight-fade" style={[StyleSheet.absoluteFill, moves?.fade]}>
          <Animated.View
            testID="flight-ground"
            style={[
              styles.ground,
              place,
              { borderRadius: radius.card, backgroundColor: fill },
              moves?.ground,
            ]}
          >
            <InkPattern {...CURVES} on={curves} />
          </Animated.View>
          {/* Beside it, and not in it: it keeps its shape while the ground is flattened. */}
          <Animated.View testID="flight-icon" style={[styles.icon, place, moves?.icon]}>
            <Icon name={symbolOf(icon)} size="heading" tintColor={on} fixed />
          </Animated.View>
        </Animated.View>
      </View>
    </FullWindowOverlay>
  );
}

const styles = StyleSheet.create({
  ground: {
    overflow: 'hidden',
    position: 'absolute',
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
  },
});
