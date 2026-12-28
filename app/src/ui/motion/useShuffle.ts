import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import { movements, timingOf } from './movements';
import { HALF, openAt, paceOf, timeOf, type ShuffleWay } from './shuffle';

/** A pile that steps aside; another object each time. `key`: the card put off, or brought back. */
export type Shuffle = { key: string; way: ShuffleWay };

/** Read by what is in the pile, on the UI thread: how much of the movement is done, and `openAt`'s floor. */
export type ShuffleClock = { progress: SharedValue<number>; floor: SharedValue<number> };

const entering = timingOf('enter');
const nameOf = { under: 'shuffle', over: 'unshuffle' } as const;

/**
 * Moves the pile (review-later design D5): one value from 0 to 1, by the clock. Something else done
 * meanwhile, `hurried`, brings it to its end at once; another card starts with the pile already aside, and
 * the same one turns round from where it is. `onEnd`: told by a timer, whatever stops the movement.
 */
export function useShuffle<Shuffled extends Shuffle>(
  shuffle: Shuffled | null,
  hurried: boolean,
  onEnd: (shuffle: Shuffled) => void,
): { clock: ShuffleClock; /** The card is over the others. */ over: boolean } {
  const progress = useSharedValue(0);
  const floor = useSharedValue(0);
  /** The one whose card has changed sides. */
  const [turned, setTurned] = useState<Shuffle | null>(null);
  const running = useRef<{ shuffle: Shuffle; from: number; at: number; ms: number } | null>(null);
  const lastAt = useRef(-Infinity);
  const end = useRef(onEnd);
  useLayoutEffect(() => {
    end.current = onEnd;
  });

  // Not an effect of layout: `useAnimatedStyle` gives a style its new function in a `useEffect` (Reanimated
  // 4.7.1), and iOS may draw in between; a card still in its seat would show the start of the movement as it
  // ends. Those of the cards run before this one, and all reach the UI thread together.
  useEffect(() => {
    if (shuffle === null) {
      running.current = null;
      // The next one starts from here from its first image.
      scheduleOnUI(() => {
        'worklet';
        progress.set(0);
        floor.set(0);
      });
      return;
    }
    const now = Date.now();
    const before = running.current;
    const turnsRound = before?.shuffle.key === shuffle.key;
    const was = before?.shuffle.way ?? null;
    const timing = timingOf(nameOf[shuffle.way]);
    const whole = movements[nameOf[shuffle.way]].duration * paceOf(now - lastAt.current);
    const done =
      before === null ? 0 : Math.min(1, before.from + (now - before.at) / Math.max(1, before.ms));
    const from = turnsRound ? 1 - done : 0;
    lastAt.current = now;
    running.current = { shuffle, from, at: now, ms: whole };
    scheduleOnUI(() => {
      'worklet';
      const aside = was === null ? 0 : openAt(was, timeOf(was, progress.get()), floor.get());
      floor.set(turnsRound ? 0 : aside);
      progress.set(from);
      progress.set(withTiming(1, { ...timing, duration: (1 - from) * whole }));
    });
  }, [floor, progress, shuffle]);

  useEffect(() => {
    if (shuffle === null) {
      return;
    }
    const { from, ms } = running.current ?? { from: 0, ms: 0 };
    if (hurried) {
      scheduleOnUI(() => {
        'worklet';
        // Stopped first: Reanimated goes on with the time of a movement to the same end.
        progress.set(progress.get());
        progress.set(withTiming(1, entering));
      });
    }
    const half = timeOf(shuffle.way, HALF);
    const turn = setTimeout(
      () => setTurned(shuffle),
      hurried ? movements.enter.duration / 2 : Math.max(0, (half - from) * ms),
    );
    const over = setTimeout(
      () => {
        running.current = null;
        end.current(shuffle);
      },
      hurried ? movements.enter.duration : (1 - from) * ms,
    );
    return () => {
      clearTimeout(turn);
      clearTimeout(over);
    };
  }, [hurried, progress, shuffle]);

  const clock = useMemo(() => ({ progress, floor }), [floor, progress]);
  return { clock, over: (shuffle?.way === 'over') === (shuffle !== null && turned === shuffle) };
}
