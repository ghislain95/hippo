import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { timingOf } from './movements';

type Props = {
  open: boolean;
  /** What it unfolds. Closing, it shows the last ones it was given open: the caller may give none. */
  children: ReactNode;
  /** Drawn open for the first time, it unfolds instead of being simply there: a row that comes. */
  appears?: boolean;
  /** It then opens and closes at once: what is told to come in sight is measured at its place. */
  still?: boolean;
  /** The `gap` of its parent, which would come and go in one image with it. */
  gap?: number;
  /** How far the shadow of what it holds goes, in points: cut any closer while it moves. */
  bleed?: number;
  /**
   * The surface it is a part of, drawn under it while it moves: what it holds fades, and the page would
   * show through the card its row is in.
   */
  ground?: StyleProp<ViewStyle>;
  /** At rest again after it moved, or changed at once: open, or closed with nothing of it left. */
  onSettled?: (open: boolean) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** What it holds is not drawn again once it closes: it leaves as it was. */
const Held = memo(
  ({ children }: { held: boolean; children: ReactNode }) => children,
  (_, next) => next.held,
);
Held.displayName = 'Held';

/** How far above its place what unfolds comes from, in points: from under what opens it. */
const UNDER = 10;

/** The setting of now decides (`useReducedMotion`), not the one Reanimated read at the launch. */
const TIMINGS = {
  opens: { ...timingOf('unfold'), reduceMotion: ReduceMotion.Never },
  closes: { ...timingOf('fold'), reduceMotion: ReduceMotion.Never },
};

/**
 * What unfolds in place, and folds again (fluid-changes design D1): its height follows, so what is below
 * is pushed and comes back with it, and a touch halfway takes it back from where it is. The only height the
 * app animates. Open at rest, it is a plain view, as high as what it holds; closed, it is nothing. With
 * reduced motion, and `still`, it is there or gone at once.
 */
export function Fold({
  open,
  appears = false,
  still = false,
  onSettled,
  children,
  ...props
}: Props) {
  const atOnce = useReducedMotion() || still;
  // One state for both: React may drop what is set while it draws when another update waits.
  const [{ was, state }, setDrawn] = useState<{ was: boolean; state: 'rests' | 'moves' | 'gone' }>({
    was: open,
    state: open ? (appears && !atOnce ? 'moves' : 'rests') : 'gone',
  });
  if (open !== was) {
    setDrawn({ was: open, state: atOnce ? (open ? 'rests' : 'gone') : 'moves' });
  }
  const told = useRef(onSettled);
  useEffect(() => {
    told.current = onSettled;
  });
  const gone = state === 'gone';
  useEffect(() => {
    if (state !== 'moves') {
      told.current?.(state === 'rests');
    }
  }, [state]);

  return gone ? null : (
    <Folding
      {...props}
      open={open}
      moves={state === 'moves'}
      onEnd={(opened) =>
        // It may have been told the other way since.
        setDrawn((now) => (now.was === opened ? { ...now, state: opened ? 'rests' : 'gone' } : now))
      }
    >
      <Held held={!open}>{children}</Held>
    </Folding>
  );
}

type FoldingProps = Pick<
  Props,
  'children' | 'gap' | 'bleed' | 'ground' | 'style' | 'testID' | 'onLayout'
> & {
  open: boolean;
  moves: boolean;
  onEnd: (opened: boolean) => void;
};

/** Mounted each time it opens: its first image is closed, whatever it was before. */
function Folding({
  open,
  moves,
  onEnd,
  gap = 0,
  bleed = 0,
  ground,
  style,
  children,
  testID = 'fold',
  onLayout,
}: FoldingProps) {
  const { height: window } = useWindowDimensions();
  const content = useRef<ViewInstance>(null);
  const opened = useSharedValue(moves && open ? 0 : 1);
  const full = useSharedValue(0);

  // Before iOS draws it: the height is known at the first image. What is beyond a window is out of sight,
  // and comes at once at the end: a long list would rush by.
  useLayoutEffect(() => {
    if (!moves) {
      // Told to be there at once while it was closing: that movement would go on, and end unseen.
      opened.set(1);
      return;
    }
    const height = content.current?.getBoundingClientRect().height ?? 0;
    full.set(Math.min(height, window) + bleed);
    opened.set(
      withTiming(open ? 1 : 0, open ? TIMINGS.opens : TIMINGS.closes, (finished) => {
        if (finished) {
          scheduleOnRN(onEnd, open);
        }
      }),
    );
    // Told once for each way: another window, or another `onEnd`, does not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, open]);

  const frame = useAnimatedStyle(() => ({
    height: moves ? full.get() * opened.get() : 'auto',
    marginTop: -gap * (1 - opened.get()),
    marginBottom: -bleed * opened.get(),
  }));
  const inside = useAnimatedStyle(() => ({
    // Out of the flow while it moves: Yoga would make it no higher than what it is in, nothing at the first
    // image. Told with the height, not by React: an image before it, the block would have none.
    position: moves ? 'absolute' : 'relative',
    opacity: Math.min(opened.get() * 1.5, 1),
    transform: [{ translateY: -UNDER * (1 - opened.get()) }],
  }));

  return (
    <Animated.View
      testID={testID}
      onLayout={onLayout}
      collapsable={false}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      style={[{ overflow: moves ? 'hidden' : 'visible', marginHorizontal: -bleed }, frame]}
    >
      {moves && ground !== undefined ? (
        <View testID="fold-ground" style={[styles.ground, ground]} />
      ) : null}
      <Animated.View
        ref={content}
        style={[{ marginHorizontal: bleed, marginBottom: bleed }, style, styles.free, inside]}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  free: { top: 0, left: 0, right: 0 },
  ground: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
});
