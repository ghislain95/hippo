import { useMemo } from 'react';
import { usePanGesture } from 'react-native-gesture-handler';
import {
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { CARD_PAN, heldAt, outcomeOf, takenAt, type CardWay } from './cardPan';
import type { Hold } from './held';
import { settleSpring, timingOf } from './movements';
import type { ScrollPosition } from './scroll';

const entering = timingOf('enter');

/** Further than any finger goes, in points. */
const NEVER = 100_000;

type Options = {
  testID: string;
  /** The card in front alone is taken. */
  enabled: boolean;
  /** The width of the screen. */
  width: number;
  /** What it does on each side. */
  right: CardWay;
  left: CardWay;
  /** It goes straight back to its place. */
  reducedMotion: boolean;
  /** What the finger does to the card, which this writes while it holds it. */
  hold: Hold;
  /** The size of the card, in points. */
  size: SharedValue<{ width: number; height: number }>;
  /** How far the finger took it, for the words of its sides. */
  pull: SharedValue<number>;
  /**
   * How much of its way to its place the next card has done, from 0 to 1: whole at the third, on a side
   * where this one leaves.
   */
  lift: SharedValue<number>;
  /** Where the finger holds it, from its top left corner: it turns around that point. Null before. */
  grip: SharedValue<{ x: number; y: number } | null>;
  position: ScrollPosition;
  /** Null as long as the card is not on its way out. */
  leftAt: SharedValue<number | null>;
  /**
   * Sends the card away at this speed, by the side it is on (1 on the right, -1 on the left), from where
   * the screen is scrolled. A worklet: the card never waits for React.
   */
  leave: (speed: number, at: number, side: 1 | -1) => void;
  /** A finger is laid on it, whatever it does next. */
  onTouch: () => void;
  /** It is not any more: lifted, or taken by the scroll or by iOS. */
  onRelease: () => void;
  /** It crossed a third, either way: let go now, it would leave (`aims`) or not. */
  onCross: (aims: boolean) => void;
  /** It leaves by this side. */
  onLeave: (side: 'right' | 'left') => void;
  /** Let go to this side, it does something there and comes back. */
  onStay: (side: 'right' | 'left') => void;
  /** It comes back without doing anything. */
  onBack: () => void;
};

/**
 * A finger that takes a card sideways (review-deck design D8), followed on the UI thread. Up and down
 * stay to the scroll, the left edge to iOS. Interrupted by iOS, it does nothing.
 */
export function useCardPan({
  testID,
  enabled,
  width,
  right,
  left,
  reducedMotion,
  hold,
  size,
  pull,
  lift,
  grip,
  position,
  leftAt,
  leave,
  onTouch,
  onRelease,
  onCross,
  onLeave,
  onStay,
  onBack,
}: Options) {
  /** Where the finger would be for the card to be where it was taken: on its way back, maybe. */
  const start = useSharedValue(0);
  /** The side it would go to, let go now: 1 on the right, -1 on the left, 0 for neither. */
  const beyond = useSharedValue(0);

  const { held, from, x, y: went } = hold;
  const config = useMemo(() => {
    const { slop } = CARD_PAN;
    const third = width * CARD_PAN.share;
    const ways = { right, left };
    return {
      // One pan at a time: the tests find it by this name.
      testID: enabled ? testID : undefined,
      enabled,
      maxPointers: 1,
      hitSlop: { left: -CARD_PAN.edge },
      failOffsetY: [-slop, slop] as [number, number],
      ...sidesTaken(right !== null, left !== null),
      // iOS tells it as the finger touches, before it is known to go sideways.
      onBegin: (event: { x: number; y: number }) => {
        'worklet';
        scheduleOnRN(onTouch);
        if (reducedMotion) {
          return;
        }
        const { width: wide, height: high } = size.get();
        const laid = {
          x: wide === 0 ? 0 : event.x / wide - 0.5,
          y: high === 0 ? 0 : event.y / high - 0.5,
        };
        // Still on its way back to flat, it goes on from there: no jump.
        from.set(held.get() === 0 ? laid : withTiming(laid, entering));
        held.set(withDelay(CARD_PAN.rest, withTiming(1, entering)));
      },
      onActivate: (event: { x: number; y: number }) => {
        'worklet';
        if (!reducedMotion) {
          held.set(withTiming(1, entering));
        }
        start.set(takenAt(x.get(), width, ways));
        // Setting it stops the way back.
        x.set(x.get());
        if (start.get() === 0) {
          // Taken again on its way back, it goes on turning around the same point: no jump.
          grip.set({ x: event.x, y: event.y });
        }
      },
      onUpdate: (event: { translationX: number; translationY: number }) => {
        'worklet';
        if (leftAt.get() !== null) {
          return;
        }
        went.set(event.translationY);
        const dx = heldAt(start.get() + event.translationX, width, ways);
        x.set(dx);
        pull.set(dx);
        const leaves = (dx > 0 ? right : left) === 'leaves';
        lift.set(leaves ? Math.min(1, Math.abs(dx) / third) : 0);
        const side = dx >= third ? 1 : dx <= -third ? -1 : 0;
        if (side !== beyond.get()) {
          beyond.set(side);
          scheduleOnRN(onCross, side !== 0 && leaves);
        }
      },
      onDeactivate: (event: { translationX: number; velocityX: number; canceled: boolean }) => {
        'worklet';
        beyond.set(0);
        if (leftAt.get() !== null) {
          // Passed by its button while a finger held it: it goes on its way.
          return;
        }
        const speed = event.velocityX;
        const moved = event.translationX;
        const dx = heldAt(start.get() + moved, width, ways);
        const outcome = event.canceled ? 'back' : outcomeOf(dx, moved, speed, width, ways);
        if (outcome !== 'back' && ways[outcome] === 'leaves') {
          leave(speed, position.get(), outcome === 'right' ? 1 : -1);
          scheduleOnRN(onLeave, outcome);
          return;
        }
        // Reanimated drops a speed that goes away from their place. `lift` grows either way.
        for (const [value, per] of [
          [x, 1],
          [pull, 1],
          [lift, dx < 0 ? -third : third],
        ] as const) {
          value.set(reducedMotion ? 0 : withSpring(0, { ...settleSpring, velocity: speed / per }));
        }
        if (outcome === 'back') {
          scheduleOnRN(onBack);
        } else {
          scheduleOnRN(onStay, outcome);
        }
      },
      // Lifted, taken by the scroll or by iOS, before the card was taken or after.
      onFinalize: () => {
        'worklet';
        held.set(withTiming(0, entering));
        went.set(withTiming(0, entering));
        scheduleOnRN(onRelease);
      },
    };
  }, [
    testID,
    beyond,
    enabled,
    from,
    grip,
    held,
    leave,
    left,
    leftAt,
    lift,
    onBack,
    onCross,
    onLeave,
    onRelease,
    onStay,
    onTouch,
    position,
    pull,
    reducedMotion,
    right,
    size,
    start,
    went,
    width,
    x,
  ]);

  return usePanGesture(config);
}

/**
 * How far sideways iOS gives the finger to the card, and to what is around it on a side where the card has
 * nothing to do. With nothing on either, the card is never taken: it only leans while it is held.
 */
function sidesTaken(right: boolean, left: boolean) {
  const { slop } = CARD_PAN;
  if (right && left) {
    return { activeOffsetX: [-slop, slop] as [number, number] };
  }
  if (right || left) {
    return right
      ? { activeOffsetX: slop, failOffsetX: -slop }
      : { activeOffsetX: -slop, failOffsetX: slop };
  }
  return {
    activeOffsetX: [-NEVER, NEVER] as [number, number],
    failOffsetX: [-slop, slop] as [number, number],
  };
}
