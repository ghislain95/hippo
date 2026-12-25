import { useAnimatedReaction, useDerivedValue } from 'react-native-reanimated';

import { tick } from '@/ui/haptics';
import { useAnswers, type Answer } from '@/ui/motion/useAnswers';
import { useBurst } from '@/ui/motion/useBurst';
import { useCrossed } from '@/ui/motion/useCrossed';
import { scrolledFor, useDive } from '@/ui/motion/useDive';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { SceneScroll } from './useSceneScroll';

/** Past this many points of scroll, the mascot is going under: it does not answer any more. */
const ANSWERS_UNTIL = 60;

/** Under the water by its own height, then by this much, nothing of it is seen (points). */
const WHOLLY = 20;

/** The groups of bubbles that come with each answer: none, its ring comes alone. */
const BUBBLES: Record<Answer, number> = { loop: 2, stretch: 4, dive: 3, sway: 0 };
/** And with its passage under the water by the scroll, then back. */
const [GOING_UNDER, COMING_BACK] = [4, 2];

/**
 * What the mascot of the scene does by itself, on the UI thread: it dives with the scroll and hops
 * (`useDive`), leaves bubbles where half of it goes under (living-today design D5), and, in a view inside
 * the one that dives, answers the finger (D4). `above` is how much of it is over the water, in points.
 */
export function useSceneMascot({ depth, greets }: SceneScroll, above: number) {
  const reducedMotion = useReducedMotion();
  const dive = useDive(depth, greets);
  const { answering, answer } = useAnswers(above + WHOLLY);
  const { burst, seen } = useBurst();

  const half = scrolledFor(above / 2);
  const under = useCrossed(useDerivedValue(() => depth.get() - half));
  useAnimatedReaction(
    () => ({ isUnder: under.get(), at: depth.get() }),
    (now, before) => {
      // By the scroll only: with the hour, its pose changes, and its height.
      if (before !== null && now.isUnder !== before.isUnder && now.at !== before.at) {
        burst(now.isUnder ? GOING_UNDER : COMING_BACK);
      }
    },
  );

  const onPress = () => {
    if (reducedMotion || depth.get() > ANSWERS_UNTIL) {
      return;
    }
    tick();
    const given = answer();
    burst(given === null ? 0 : BUBBLES[given]);
  };
  return { dive, answering, seen, onPress };
}
