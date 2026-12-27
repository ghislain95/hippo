// A finger that takes the ink of a gauge sideways (`ui/motion/useGaugePan`), as Gesture Handler tells it.
// Only with fake timers. Imported by tests only.
import { act } from '@testing-library/react-native';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';

const tell = (event: () => void) =>
  act(async () => {
    event();
    // Jest's timers hold the microtasks too; no time goes by.
    jest.advanceTimersByTime(0);
  });

/** A finger that takes the gauge of this pan where its ink is, and how it goes on, in points. */
export async function takeGauge(testID: string) {
  const finger = createGestureController(testID);
  let dx = 0;
  await tell(() => {
    finger.begin({ x: 0, y: 0 });
    finger.activate({ x: 0, y: 0, translationX: 0, translationY: 0 });
  });
  return {
    /** To this distance from where it took it. */
    to: (points: number) => {
      dx = points;
      return tell(() => finger.update({ translationX: points }));
    },
    letGo: () => tell(() => finger.end({ translationX: dx })),
    /** iOS takes the touch away. */
    interrupt: () => tell(() => finger.cancel({ translationX: dx })),
  };
}
