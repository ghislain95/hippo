import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewProps,
} from 'react-native';

import { tick } from '@/ui/haptics';
import { movements } from '@/ui/motion/movements';
import { useScrollLock } from '@/ui/scrollLock';

/** How far the finger goes sideways before the row takes the touch, in points. */
const SLOP = 10;
/** How much more sideways than up or down a move must be to be a swipe. */
const SIDEWAYS = 2;
/** The share of the row's width beyond which a release does the action (RG-134). */
const THRESHOLD = 1 / 3;
/** How a row that leaves the list slides out. */
const OUT = {
  duration: movements.swipeOut.duration,
  easing: Easing.bezier(...movements.swipeOut.curve),
  useNativeDriver: true,
};

/** `right`: the finger goes to the right, and shows what is under the left of the row. */
export type SwipeSide = 'right' | 'left';

type Options = {
  /** The sides that do something; a side that does nothing does not move (RG-134). */
  enabled: Record<SwipeSide, boolean>;
  /** The action of that side takes the row out of the list: it slides out first. */
  leaves: (side: SwipeSide) => boolean;
  /** The row goes straight to its end position. */
  reducedMotion: boolean;
  /** Released beyond a third of the width; resolves whether it was done. */
  onSwiped: (side: SwipeSide) => Promise<boolean>;
};

export type Swipe = {
  /** For the view around the row, which holds the touch. */
  handlers: Pick<
    ViewProps,
    | 'onLayout'
    | 'onStartShouldSetResponderCapture'
    | 'onMoveShouldSetResponderCapture'
    | 'onResponderGrant'
    | 'onResponderMove'
    | 'onResponderRelease'
    | 'onResponderTerminate'
    | 'onResponderTerminationRequest'
  >;
  /** How far the row is moved, on the native side. */
  offset: Animated.Value;
  /** The side being swiped, whose action shows under the row; null at rest. */
  side: SwipeSide | null;
  /** The width of the row; 0 until it is laid out. */
  width: number;
};

/**
 * Swiping a row sideways (edition-redesign design D8), with React Native alone, as « Organiser »
 * drags (`useDrag`): no other module of the app knows how the touch is followed, so that another
 * engine would change this file only. `SwipeRow` draws it, for a line of an edition and the card
 * of « Reprendre la lecture » alike (reading-gestures design D6). The row takes the touch in the capture phase,
 * once the finger went sideways, never gives it back, and stops the scroll of the screen meanwhile
 * (`useScrollLock`): React Native blocks a native scroll only when the responder is an ancestor of
 * the scroll view. To be seen again on the simulator at each update of React Native.
 */
export function useSwipe(options: Options): Swipe {
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const lock = useScrollLock();
  const [offset] = useState(() => new Animated.Value(0, { useNativeDriver: true }));
  const [side, setSide] = useState<SwipeSide | null>(null);
  const [width, setWidth] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(0);
  /** The finger is beyond the third: a release would do the action. */
  const beyond = useRef(false);
  /** The movement of the row, let go: what follows it is not done once the finger took the row again. */
  const way = useRef<object | null>(null);
  /** The scroll of the screen is stopped by this row: it must be given back, whatever happens. */
  const [holding] = useState(createHolding);

  // A row that leaves the screen during its swipe (the edition finished, read on the other
  // iPhone) gives the scroll back.
  useEffect(
    () => () => {
      if (holding.let()) {
        lock(false);
      }
    },
    [holding, lock],
  );

  const sideOf = (dx: number): SwipeSide => (dx > 0 ? 'right' : 'left');

  const settle = useCallback(
    (to: number, then?: () => void) => {
      const own = {};
      way.current = own;
      if (latest.current.reducedMotion) {
        offset.stopAnimation();
        offset.setValue(to);
        then?.();
        return;
      }
      const animation =
        to === 0
          ? Animated.spring(offset, { toValue: 0, useNativeDriver: true, bounciness: 0 })
          : Animated.timing(offset, { ...OUT, toValue: to });
      // Whether it finished says nothing: a row taken off the screen stops it too, and still does its action.
      animation.start(() => (way.current === own ? then?.() : undefined));
    },
    [offset],
  );

  const end = useCallback(() => {
    start.current = null;
    beyond.current = false;
    holding.let();
    lock(false);
  }, [holding, lock]);

  const onStartShouldSetResponderCapture = ({ nativeEvent }: GestureResponderEvent) => {
    // Never taken on the touch itself: a tap opens the event, a long press its menu.
    start.current =
      nativeEvent.touches.length > 1 ? null : { x: nativeEvent.pageX, y: nativeEvent.pageY };
    return false;
  };

  const onMoveShouldSetResponderCapture = ({ nativeEvent }: GestureResponderEvent) => {
    const from = start.current;
    if (from === null || nativeEvent.touches.length > 1) {
      return false;
    }
    const dx = nativeEvent.pageX - from.x;
    const dy = nativeEvent.pageY - from.y;
    return (
      Math.abs(dx) > SLOP &&
      Math.abs(dx) > SIDEWAYS * Math.abs(dy) &&
      latest.current.enabled[sideOf(dx)]
    );
  };

  const follow = (pageX: number) => {
    const from = start.current;
    if (from === null) {
      return;
    }
    const dx = pageX - from.x;
    // A side that does nothing does not move.
    const allowed = dx === 0 || latest.current.enabled[sideOf(dx)] ? dx : 0;
    moved.current = allowed;
    offset.setValue(allowed);
    // A tick each time the third is crossed, either way, as in Mail (E5-10): from then on, a release
    // does the action, or no longer does it.
    const past = width > 0 && Math.abs(allowed) >= width * THRESHOLD;
    if (past !== beyond.current) {
      beyond.current = past;
      tick();
    }
    if (allowed !== 0) {
      setSide(sideOf(allowed));
    }
  };

  const onResponderGrant = ({ nativeEvent }: GestureResponderEvent) => {
    // Before the movement is stopped, which ends it.
    way.current = null;
    offset.stopAnimation();
    holding.take();
    lock(true);
    follow(nativeEvent.pageX);
  };

  const onResponderMove = ({ nativeEvent }: GestureResponderEvent) => follow(nativeEvent.pageX);

  const onResponderRelease = () => {
    const dx = moved.current;
    moved.current = 0;
    end();
    const swiped = sideOf(dx);
    if (width === 0 || Math.abs(dx) < width * THRESHOLD || !latest.current.enabled[swiped]) {
      settle(0, () => setSide(null));
      return;
    }
    const act = () =>
      latest.current.onSwiped(swiped).then(
        (done) => done,
        () => false,
      );
    if (latest.current.leaves(swiped)) {
      settle(dx > 0 ? width : -width, () => {
        const out = way.current;
        void act().then((done) => {
          // Left in place: it comes back, unless the finger took it again meanwhile.
          if (!done && way.current === out) {
            settle(0, () => setSide(null));
          }
        });
      });
      return;
    }
    settle(0, () => setSide(null));
    void act();
  };

  const onResponderTerminate = () => {
    moved.current = 0;
    end();
    settle(0, () => setSide(null));
  };

  return {
    handlers: {
      onLayout: (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width),
      onStartShouldSetResponderCapture,
      onMoveShouldSetResponderCapture,
      onResponderGrant,
      onResponderMove,
      onResponderRelease,
      onResponderTerminate,
      // Given back, the scroll view would take the move as a scroll.
      onResponderTerminationRequest: () => false,
    },
    offset,
    side,
    width,
  };
}

/** Whether a row holds the scroll of its screen, outside React: no drawing depends on it. */
function createHolding() {
  let locked = false;
  return {
    take: () => {
      locked = true;
    },
    /** Lets it go; true when it was held. */
    let: () => {
      const was = locked;
      locked = false;
      return was;
    },
  };
}
