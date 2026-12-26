import { useTransitionProgress } from 'react-native-screens';

type Movement = Pick<ReturnType<typeof useTransitionProgress>, 'progress' | 'goingForward'>;

/**
 * The movement of the screen around, as iOS writes it: `progress` goes from 0 to 1 each time it opens,
 * closes, is covered or found again; `goingForward` is 1 as it opens or is covered, by a `Modal` too, 0 as
 * it closes or is found again. Null outside a native stack.
 *
 * To be listened to, in a leaf only: the context is another object at each drawing, and a screen that also
 * gives options to its native bar would draw itself without end. The only reading of it (cards-that-open
 * design D5, D10): jest cannot move it, and a test puts values of its own here.
 */
export function useTransitionValues(): Movement | null {
  try {
    return useTransitionProgress();
  } catch {
    return null;
  }
}
