import { createContext, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { timingOf } from './movements';
import { useLaidOut, type LaidOut, type ScrollDistance } from './scroll';

/**
 * How a list is stretched by the speed of its scroll (living-library design D2): how far a part goes at
 * most (points), and from what speed (points a second); how fast the pull follows a scroll that speeds up,
 * and one that slows down (a second); the shortest time between two places of the scroll, which iOS may
 * tell at almost the same moment, and the longest before it has stopped (ms); how far no finger throws a
 * list between two of them (points).
 */
const SLACK = {
  most: 34,
  fastest: 2_600,
  takes: 15,
  loses: 6.5,
  shortest: 8,
  stopped: 50,
  jump: 200,
};

const SLACKENS = timingOf('slack');

/**
 * How far a part goes, in points, for a `pull` from -1, thrown up, to 1, thrown down, at its `place` in the
 * window, from 0 at its top to 1 at its bottom. It never falls from one part to the next one below: parts
 * that all follow it only ever spread, and never go over one another. Pure.
 */
export function slackOf(pull: number, place: number): number {
  'worklet';
  const from = Math.min(Math.max(place, 0), 1);
  return SLACK.most * pull * (pull > 0 ? from : 1 - from);
}

/** How hard a scroll pulls its list, from -1 to 1, on the UI thread; 0 at rest, and always when `still`. */
function usePull(distance: ScrollDistance, still: boolean): ScrollDistance {
  const told = useSharedValue({ y: 0, time: 0 });
  const pulled = useSharedValue(0);
  /** How much of it is lost, from 0 to 1. */
  const lost = useSharedValue(1);
  useAnimatedReaction(
    () => distance.get(),
    (y) => {
      const [from, time] = [told.get(), Date.now()];
      if (still || y === from.y || Math.abs(y - from.y) > SLACK.jump) {
        // Played again, as `still` changes, or sent somewhere, and not scrolled: where it is, and no moment
        // to count from.
        told.set({ y, time: 0 });
        return;
      }
      told.set({ y, time });
      if (time - from.time > SLACK.stopped) {
        // It was at rest: a scroll that starts has no speed yet, and a list sent to its top never has one.
        return;
      }
      const seconds = Math.max(time - from.time, SLACK.shortest) / 1_000;
      const speed = Math.min(Math.max((y - from.y) / seconds / SLACK.fastest, -1), 1);
      const was = pulled.get() * (1 - lost.get());
      const rate = Math.abs(speed) > Math.abs(was) ? SLACK.takes : SLACK.loses;
      pulled.set(was + (speed - was) * (1 - Math.exp(-seconds * rate)));
      lost.set(0);
      // By itself, once iOS tells nothing more: nothing runs at rest.
      lost.set(withDelay(SLACK.stopped, withTiming(1, SLACKENS)));
    },
  );
  const pull = useDerivedValue(() => (still ? 0 : pulled.get() * (1 - lost.get())));
  // Reanimated's own never changes; its mock gives another one at each drawing.
  const [given] = useState<ScrollDistance>(pull);
  return given;
}

type Scope = { distance: ScrollDistance; pull: ScrollDistance };

const ScopeContext = createContext<Scope | null>(null);

/**
 * Around the parts of a list that a fast scroll stretches; `distance` is how far it is from its top. Every
 * part of it has to follow (`ElasticPart`, `useSlack`): one that stayed would be gone over. `still` for as
 * long as the list also has something that does not. Nothing moves with reduced motion.
 */
export function ElasticScope({
  distance,
  still = false,
  children,
}: {
  distance: ScrollDistance;
  still?: boolean;
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const pull = usePull(distance, still || reducedMotion);
  const [scope] = useState<Scope>({ distance, pull });
  return <ScopeContext value={scope}>{children}</ScopeContext>;
}

/**
 * How far a part of the list is from its place, in points; 0 out of sight: it comes in further down, and
 * leaves further up, so that the step is never seen. For what already has a transform of its own.
 */
export function useSlack({ top, height }: Pick<LaidOut, 'top' | 'height'>): ScrollDistance {
  const scope = useContext(ScopeContext);
  if (scope === null) {
    throw new Error('What a scroll stretches must be inside an ElasticScope');
  }
  const { distance, pull } = scope;
  const { height: window } = useWindowDimensions();
  return useDerivedValue(() => {
    const pulled = pull.get();
    const place = top.get() - distance.get();
    // Not a number until iOS has laid it out: not in sight.
    const inSight = place < window && place + height.get() > 0;
    return pulled === 0 || !inSight ? 0 : slackOf(pulled, place / window);
  });
}

/** The style of a part (`useLaidOut`) that a fast scroll moves from its place. */
export function useElastic(part: Pick<LaidOut, 'top' | 'height'>) {
  const slack = useSlack(part);
  return useAnimatedStyle(() => ({ transform: [{ translateY: slack.get() }] }));
}

type PartProps = Omit<ComponentProps<typeof Animated.View>, 'onLayout'> & {
  /** Where what is around it is (`useLaidOut`). */
  above: ScrollDistance;
};

/** A part of the list that a fast scroll moves from its place. */
export function ElasticPart({ above, style, ...props }: PartProps) {
  const part = useLaidOut(above);
  const elastic = useElastic(part);
  return <Animated.View {...props} onLayout={part.onLayout} style={[style, elastic]} />;
}
