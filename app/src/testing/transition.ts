// The movement of a screen, which iOS writes and jest cannot: a test puts these values in the place of its
// own (`jest.mock('@/ui/motion/useTransitionValues', …)`) and moves them, with the times read in the trial of
// cards-that-open (design, Q6). Only with fake timers. Imported by tests only.
import { act } from '@testing-library/react-native';
import { Animated } from 'react-native';

export const transition = {
  /** How far it has gone, from 0 to 1. */
  progress: new Animated.Value(0),
  /** 1 as the screen comes or is covered, 0 as it leaves for good or is found again. */
  goingForward: new Animated.Value(1),
};

export function resetTransition(): void {
  transition.progress.setValue(0);
  transition.goingForward.setValue(1);
}

/** The progress told, an image apart. */
export async function moveTo(...values: number[]): Promise<void> {
  for (const value of values) {
    await act(async () => {
      jest.advanceTimersByTime(16);
      transition.progress.setValue(value);
    });
  }
}

/** Closed by its button, or pulled then let go: from 0 to 1 in some 400 ms, slower and slower. */
export async function runBack(): Promise<void> {
  await moveTo(0);
  for (const value of [0.3, 0.7, 0.88, 0.95, 0.98, 0.99, 0.996]) {
    await act(async () => jest.advanceTimersByTime(39));
    await moveTo(value);
  }
  await moveTo(1);
}

/** Closed from the left edge: it follows the finger, then runs to 1 at once when it is let go. */
export async function slideBack(): Promise<void> {
  await moveTo(0, 0.1, 0.3, 0.45, 0.6);
  await act(async () => jest.advanceTimersByTime(700));
  await moveTo(0.8, 1);
}
