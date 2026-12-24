import type { ImageRequireSource } from 'react-native';
import type { CSSAnimationProperties } from 'react-native-reanimated';

import { ambientOf } from '@/ui/motion/movements';

export type Pose = 'awake' | 'asleep' | 'reading' | 'diving';

type Drawing = {
  /** By what is behind it: on a dark ground, its contour has a slate edge. */
  images: { light: ImageRequireSource; dark: ImageRequireSource };
  /** The size of its source (`app/art/mascot/`), whose unit is the one of `eye`. */
  box: { width: number; height: number };
  /** The middle of its eye; null when it is closed in the drawing. */
  eye: { x: number; y: number } | null;
  /** How it moves in its place; null when only its screen moves it. */
  movement: CSSAnimationProperties | null;
};

/** The side of the eyelid, in the same unit. */
export const EYELID = 26;

/**
 * All there is to know of the shape of the mascot (art-direction design D2). Another animal is its
 * drawings in `app/art/mascot/`, `make art`, then this file.
 */
export const mascotPoses: Record<Pose, Drawing> = {
  awake: {
    images: {
      light: require('../../../assets/art/mascot-awake.png'),
      dark: require('../../../assets/art/mascot-awake-night.png'),
    },
    box: { width: 242, height: 410 },
    eye: { x: 146.6, y: 83.4 },
    // It rises first.
    movement: ambientOf({
      from: { translateY: 4 },
      to: { translateY: -4 },
      duration: 3_500,
      rest: 0.5,
    }),
  },
  asleep: {
    images: {
      light: require('../../../assets/art/mascot-asleep.png'),
      dark: require('../../../assets/art/mascot-asleep-night.png'),
    },
    box: { width: 370, height: 436 },
    eye: null,
    movement: ambientOf({ from: { scale: 1 }, to: { scale: 1.03 }, duration: 4_500, rest: 0 }),
  },
  reading: {
    images: {
      light: require('../../../assets/art/mascot-reading.png'),
      dark: require('../../../assets/art/mascot-reading-night.png'),
    },
    box: { width: 244, height: 410 },
    eye: { x: 140.2, y: 95.6 },
    movement: ambientOf({
      from: { rotate: '-2deg' },
      to: { rotate: '2deg' },
      duration: 3_000,
      rest: 0.5,
    }),
  },
  diving: {
    images: {
      light: require('../../../assets/art/mascot-diving.png'),
      dark: require('../../../assets/art/mascot-diving-night.png'),
    },
    box: { width: 412, height: 268 },
    eye: { x: 356.2, y: 174.6 },
    movement: null,
  },
};
