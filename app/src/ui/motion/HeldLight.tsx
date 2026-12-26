import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';

import { useHeldLight, type Hold } from './held';

/** Its size, in points, and how white its middle is: beyond, an icon under it falls under 3:1. */
const SIZE = 520;
export const HELD_LIGHT = 0.3;

/**
 * The light that follows a finger over what it holds (living-review design D2), the last in a frame that
 * clips it: one view, moved and faded, never drawn again.
 */
export function HeldLight({ hold }: { hold: Hold }) {
  const lit = useHeldLight(hold);
  return <Animated.View {...DECORATION} testID="held-light" style={[styles.light, lit]} />;
}

const styles = StyleSheet.create({
  light: {
    backgroundImage: `radial-gradient(circle, rgba(255, 255, 255, ${HELD_LIGHT}), rgba(255, 255, 255, 0) 62%)`,
    borderRadius: SIZE / 2,
    height: SIZE,
    left: '50%',
    marginLeft: -SIZE / 2,
    marginTop: -SIZE / 2,
    position: 'absolute',
    top: '50%',
    width: SIZE,
  },
});
