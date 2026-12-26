import {
  Image,
  StyleSheet,
  useWindowDimensions,
  View,
  type ImageRequireSource,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { driftOf } from '@/ui/motion/movements';

import { DECORATION } from './decoration';
import { ON_WATER, WATER, type SeaLook } from './water';

const water: ImageRequireSource = require('../../../assets/art/wave-water.png');
const edge: ImageRequireSource = require('../../../assets/art/wave-edge.png');
const lines: ImageRequireSource = require('../../../assets/art/wave-lines.png');

/**
 * The drawing of a wave (`app/art/wave.svg`), in points: it comes back to itself every `period`, and
 * swells around `line`, down from its top; its last thin line ends at `foot`.
 */
export const WAVE = { width: 640, height: 60, period: 200, line: 10, foot: 42 };

/** The widest window the drawing covers wherever it has drifted; wider, it grows with it. */
const WIDEST = WAVE.width - WAVE.period;

/** Points for a unit of the drawing. */
export const waveUnit = (window: { width: number }) => Math.max(1, window.width / WIDEST);

export type Sea = 'far' | 'middle' | 'near';

/** One drawing for the three: each has its pace, and its own place in the swell. */
const drifts: Record<Sea, { duration: number; phase: number; backwards?: boolean }> = {
  far: { duration: 19_000, phase: 0 },
  middle: { duration: 27_000, phase: 0.35, backwards: true },
  near: { duration: 23_000, phase: 0.3 },
};

/** Over the water, and its edge on a dark sky, where ink would melt into the night. */
const FAINT = { lines: 0.34, edge: 0.55 };

type Props = {
  sea: Sea;
  look: SeaLook;
  /** What `useAmbient` answers for the whole sea; false, the wave stops where it is. */
  moves: boolean;
  testID?: string;
};

/**
 * One of the three waves of a sea (today-scene design D2, D3): it fills the frame it is in, water down to
 * its bottom. Its images are only moved, never drawn again.
 */
export function Wave({ sea, look, moves, testID = `wave-${sea}` }: Props) {
  const unit = waveUnit(useWindowDimensions());
  const height = WAVE.height * unit;
  const opacity = sea === 'near' ? WATER : 1;
  const colour = look.sea[sea];
  return (
    <View {...DECORATION} testID={testID} style={styles.frame}>
      <Animated.View
        testID={`${testID}-drift`}
        style={[
          { width: WAVE.width * unit, height },
          driftOf({ ...drifts[sea], period: WAVE.period * unit, plays: moves }),
        ]}
      >
        <Image
          testID={`${testID}-water`}
          source={water}
          style={[styles.mask, { tintColor: colour, opacity }]}
        />
        <Image
          testID={`${testID}-lines`}
          source={lines}
          style={[styles.mask, { tintColor: ON_WATER, opacity: FAINT.lines }]}
        />
        <Image
          testID={`${testID}-edge`}
          source={edge}
          style={[
            styles.mask,
            { tintColor: look.written, opacity: look.ground === 'dark' ? FAINT.edge : 1 },
          ]}
        />
      </Animated.View>
      <View
        testID={`${testID}-depth`}
        style={[styles.depth, { top: height, backgroundColor: colour, opacity }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  mask: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  depth: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
