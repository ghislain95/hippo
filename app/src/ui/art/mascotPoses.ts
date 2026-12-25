import type { ImageRequireSource } from 'react-native';
import type { CSSAnimationProperties } from 'react-native-reanimated';

import { ambientOf } from '@/ui/motion/movements';
import { stripsOf, type Box, type Strip } from '@/ui/motion/sway';

import { bodies, STRIPS } from './mascotCut';
import { mascotPieces } from './mascotPieces';

export type Pose = 'awake' | 'asleep' | 'reading' | 'diving';

type Drawing = {
  /** By what is behind it: on a dark ground, its contour has a slate edge. Its head, if it has a body. */
  images: { light: ImageRequireSource; dark: ImageRequireSource };
  /** The size of its source (`app/art/mascot/`), whose unit is the one of `eye`. */
  box: { width: number; height: number };
  /** The middle of its eye; null when it is closed in the drawing. */
  eye: { x: number; y: number } | null;
  /** How it moves in its place, in one piece; null when only its screen moves it. */
  movement: CSSAnimationProperties | null;
  /** Its body, which undulates in that movement; null when it is curled up, and drawn in one piece. */
  body: CutBody | null;
};

type CutBody = {
  /** The size its images are made for, in points: `head` and `strips` are places in it. */
  size: { width: number; height: number };
  head: Box;
  strips: Strip[];
  /** The image of each strip. */
  images: { light: ImageRequireSource[]; dark: ImageRequireSource[] };
};

/** The side of the eyelid, in the same unit. */
export const EYELID = 26;

/** The images of a pose that has a body, cut by `make art`, and where each is in the drawing. */
function cut(pose: keyof typeof bodies): Pick<Drawing, 'images' | 'body'> {
  const { size, ...body } = bodies[pose];
  const { light, dark } = mascotPieces[pose];
  return {
    images: { light: light.head, dark: dark.head },
    body: {
      size,
      ...stripsOf(body, size, STRIPS),
      images: { light: light.strips, dark: dark.strips },
    },
  };
}

/**
 * All there is to know of the shape of the mascot (art-direction design D2). Another animal is its
 * drawings in `app/art/mascot/`, this file and `mascotCut.ts`, then `make art`.
 */
export const mascotPoses: Record<Pose, Drawing> = {
  awake: {
    ...cut('awake'),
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
    body: null,
  },
  reading: {
    ...cut('reading'),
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
    ...cut('diving'),
    box: { width: 412, height: 268 },
    eye: { x: 356.2, y: 174.6 },
    movement: null,
  },
};
