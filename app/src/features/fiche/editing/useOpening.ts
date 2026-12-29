import { useEffect, useRef, useState, type RefObject } from 'react';
import type { TextInputInstance } from 'react-native';
import {
  cancelAnimation,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { afterDrawn } from '@/ui/afterDrawn';
import { timingOf } from '@/ui/motion/movements';
import { useReducedMotion } from '@/ui/useReducedMotion';

export type Opening = {
  /** From 0, the words of the passage, to 1, its field. */
  turned: SharedValue<number>;
  /** The field is there, and what it took the place of is gone. */
  opened: boolean;
  first: RefObject<TextInputInstance | null>;
};

/**
 * A field that takes the place of the words of a passage, and only then the keyboard: iOS holds the screen
 * while it loads the first one, and what still moved would stop there (fiche-passages design D10). The end is
 * told by the movement itself, as long as the one of the actions that leave: a timer of React would not wait
 * for a screen that is held. Given up before its end, no keyboard comes.
 */
export function useOpening(writing: boolean): Opening {
  const reducedMotion = useReducedMotion();
  const turned = useSharedValue(0);
  const [opened, setOpened] = useState(false);
  const first = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (!writing) {
      return;
    }
    if (reducedMotion) {
      turned.set(1);
      return afterDrawn(() => setOpened(true));
    }
    turned.set(
      withTiming(1, timingOf('press'), (finished) => {
        if (finished) {
          scheduleOnRN(setOpened, true);
        }
      }),
    );
    return () => cancelAnimation(turned);
  }, [reducedMotion, turned, writing]);
  // Once what left is gone from the screen: this is after the drawing without it.
  useEffect(() => {
    if (opened && writing) {
      first.current?.focus();
    }
  }, [opened, writing]);
  return { turned, opened, first };
}
