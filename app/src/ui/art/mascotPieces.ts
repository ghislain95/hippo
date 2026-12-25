// Written by `make art` (app/art/build.mjs), never by hand.
import type { ImageRequireSource } from 'react-native';

import type { bodies } from './mascotCut';

/** The images of a pose that has a body: its head, then its strips, from the neck to the tail. */
export type Pieces = { head: ImageRequireSource; strips: ImageRequireSource[] };

export const mascotPieces: Record<keyof typeof bodies, Record<'light' | 'dark', Pieces>> = {
  awake: {
    light: {
      head: require('../../../assets/art/mascot-awake-head.png'),
      strips: [
        require('../../../assets/art/mascot-awake-1.png'),
        require('../../../assets/art/mascot-awake-2.png'),
        require('../../../assets/art/mascot-awake-3.png'),
        require('../../../assets/art/mascot-awake-4.png'),
        require('../../../assets/art/mascot-awake-5.png'),
        require('../../../assets/art/mascot-awake-6.png'),
        require('../../../assets/art/mascot-awake-7.png'),
        require('../../../assets/art/mascot-awake-8.png'),
        require('../../../assets/art/mascot-awake-9.png'),
        require('../../../assets/art/mascot-awake-10.png'),
      ],
    },
    dark: {
      head: require('../../../assets/art/mascot-awake-night-head.png'),
      strips: [
        require('../../../assets/art/mascot-awake-night-1.png'),
        require('../../../assets/art/mascot-awake-night-2.png'),
        require('../../../assets/art/mascot-awake-night-3.png'),
        require('../../../assets/art/mascot-awake-night-4.png'),
        require('../../../assets/art/mascot-awake-night-5.png'),
        require('../../../assets/art/mascot-awake-night-6.png'),
        require('../../../assets/art/mascot-awake-night-7.png'),
        require('../../../assets/art/mascot-awake-night-8.png'),
        require('../../../assets/art/mascot-awake-night-9.png'),
        require('../../../assets/art/mascot-awake-night-10.png'),
      ],
    },
  },
  reading: {
    light: {
      head: require('../../../assets/art/mascot-reading-head.png'),
      strips: [
        require('../../../assets/art/mascot-reading-1.png'),
        require('../../../assets/art/mascot-reading-2.png'),
        require('../../../assets/art/mascot-reading-3.png'),
        require('../../../assets/art/mascot-reading-4.png'),
        require('../../../assets/art/mascot-reading-5.png'),
        require('../../../assets/art/mascot-reading-6.png'),
        require('../../../assets/art/mascot-reading-7.png'),
        require('../../../assets/art/mascot-reading-8.png'),
        require('../../../assets/art/mascot-reading-9.png'),
        require('../../../assets/art/mascot-reading-10.png'),
      ],
    },
    dark: {
      head: require('../../../assets/art/mascot-reading-night-head.png'),
      strips: [
        require('../../../assets/art/mascot-reading-night-1.png'),
        require('../../../assets/art/mascot-reading-night-2.png'),
        require('../../../assets/art/mascot-reading-night-3.png'),
        require('../../../assets/art/mascot-reading-night-4.png'),
        require('../../../assets/art/mascot-reading-night-5.png'),
        require('../../../assets/art/mascot-reading-night-6.png'),
        require('../../../assets/art/mascot-reading-night-7.png'),
        require('../../../assets/art/mascot-reading-night-8.png'),
        require('../../../assets/art/mascot-reading-night-9.png'),
        require('../../../assets/art/mascot-reading-night-10.png'),
      ],
    },
  },
  diving: {
    light: {
      head: require('../../../assets/art/mascot-diving-head.png'),
      strips: [
        require('../../../assets/art/mascot-diving-1.png'),
        require('../../../assets/art/mascot-diving-2.png'),
        require('../../../assets/art/mascot-diving-3.png'),
        require('../../../assets/art/mascot-diving-4.png'),
        require('../../../assets/art/mascot-diving-5.png'),
        require('../../../assets/art/mascot-diving-6.png'),
        require('../../../assets/art/mascot-diving-7.png'),
        require('../../../assets/art/mascot-diving-8.png'),
        require('../../../assets/art/mascot-diving-9.png'),
        require('../../../assets/art/mascot-diving-10.png'),
      ],
    },
    dark: {
      head: require('../../../assets/art/mascot-diving-night-head.png'),
      strips: [
        require('../../../assets/art/mascot-diving-night-1.png'),
        require('../../../assets/art/mascot-diving-night-2.png'),
        require('../../../assets/art/mascot-diving-night-3.png'),
        require('../../../assets/art/mascot-diving-night-4.png'),
        require('../../../assets/art/mascot-diving-night-5.png'),
        require('../../../assets/art/mascot-diving-night-6.png'),
        require('../../../assets/art/mascot-diving-night-7.png'),
        require('../../../assets/art/mascot-diving-night-8.png'),
        require('../../../assets/art/mascot-diving-night-9.png'),
        require('../../../assets/art/mascot-diving-night-10.png'),
      ],
    },
  },
};
