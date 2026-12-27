import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';

import {
  bubblesOf,
  crossingAt,
  crossOf,
  movements,
  TILT,
  tiltOf,
  whenOf,
} from '@/ui/motion/movements';
import { ON_PICTURE } from '@/ui/onPicture';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { DECORATION } from './decoration';
import { Mascot } from './Mascot';

/** How high the mascot is, in points: its images are sharp up to 200 (`mascotCut.ts`). */
const HEIGHT = 190;

/** How far down the window its middle is halfway, as a part of its height: over what is written there. */
const MIDDLE = 0.364;

/** Where it leaves bubbles, as parts of its way, and how far aside each group drifts, in points. */
const WAKE = [
  [0.26, -8],
  [0.35, 10],
  [0.44, -5],
  [0.53, 12],
  [0.62, -10],
  [0.71, 6],
] as const;

/** They come out from under its tail: once its middle is that much further on its way. */
const TAIL = 0.12;

/** The bubbles of a group, which comes back every third one: their place around its middle, their size. */
const GROUPS = [
  [
    [-13, 6, 8],
    [3, -7, 5],
    [12, 9, 11],
  ],
  [
    [-9, -8, 4],
    [5, 3, 12],
    [16, -10, 6],
  ],
  [
    [-15, -2, 10],
    [0, 10, 5],
    [10, -6, 7],
  ],
] as const;

/**
 * The mascot dives across the window, once, when it is first drawn (hundredth-item design D10), on a dark
 * ground and behind what is written: in a view that fills the window. It comes from beyond an edge and
 * goes beyond the other: if nothing plays, nothing is seen, and it is taken away by the clock.
 *
 * With reduced motion it is still, in the middle, and stays. At the accessibility text sizes there is
 * none: the text takes its room.
 */
export function Crossing() {
  const window = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const reducedMotion = useReducedMotion();
  const [crosses, setCrosses] = useState(!reducedMotion);
  if (reducedMotion && crosses) {
    // For good: the end of the setting does not send it off.
    setCrosses(false);
  }
  const [across, setAcross] = useState(false);
  useEffect(() => {
    if (!crosses) {
      return;
    }
    const timer = setTimeout(() => setAcross(true), movements.crossing.duration);
    return () => clearTimeout(timer);
  }, [crosses]);

  if (across || large) {
    return null;
  }
  return (
    <View
      {...DECORATION}
      testID="crossing"
      style={[styles.place, { top: MIDDLE * window.height - HEIGHT / 2 }]}
    >
      {crosses ? <CrossingMascot width={window.width} /> : <StillMascot />}
    </View>
  );
}

/** Its tilt is in a view of its own: a step in it would stop it on its way (`tiltOf`). */
function CrossingMascot({ width }: { width: number }) {
  // Decided once: another animation given later would play again.
  const [{ start, way, tilt, wake }] = useState(() => ({
    start: crossingAt(width, 0),
    way: crossOf(width),
    tilt: tiltOf(),
    wake: WAKE.map(([part, aside]) => ({
      place: crossingAt(width, part),
      rising: bubblesOf(whenOf('crossing', part + TAIL), aside),
    })),
  }));
  return (
    <>
      {wake.map(({ place, rising }, index) => (
        <Animated.View
          key={index}
          testID="crossing-bubbles"
          style={[
            styles.group,
            { left: width / 2 + place.translateX, top: HEIGHT / 2 + place.translateY },
            rising,
          ]}
        >
          {GROUPS[index % GROUPS.length]?.map(([left, top, size]) => (
            <View
              key={left}
              style={[
                styles.bubble,
                {
                  left: left - size / 2,
                  top: top - size / 2,
                  width: size,
                  height: size,
                  borderRadius: size / 2,
                },
              ]}
            />
          ))}
        </Animated.View>
      ))}
      <Animated.View
        testID="crossing-way"
        style={[
          { transform: [{ translateX: start.translateX }, { translateY: start.translateY }] },
          way,
        ]}
      >
        <Animated.View testID="crossing-tilt" style={tilt}>
          <Mascot pose="diving" height={HEIGHT} ground="dark" moves />
        </Animated.View>
      </Animated.View>
    </>
  );
}

function StillMascot() {
  return (
    <View testID="crossing-still" style={{ transform: [{ rotate: TILT.halfway }] }}>
      <Mascot pose="diving" height={HEIGHT} ground="dark" moves={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: HEIGHT,
    alignItems: 'center',
  },
  group: {
    position: 'absolute',
    width: 0,
    height: 0,
    // Unseen until the engine plays its movement, and after it.
    opacity: 0,
  },
  bubble: {
    position: 'absolute',
    borderColor: ON_PICTURE,
    borderWidth: 1.4,
  },
});
