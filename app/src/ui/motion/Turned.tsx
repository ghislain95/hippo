import { memo, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { timingOf } from './movements';

type Props = {
  /** What tells one look from the next: another one, and the look before fades out over it. */
  face: string | number | boolean;
  /**
   * It is drawn on a surface that hides what is under it: the new look is whole from its first image.
   * Without a surface (a text, an icon), both would be read one over the other: the new one fades in.
   */
  solid?: boolean;
  /**
   * Its place has a size of its own, and the look fills it. Never in a place that is as high as what it
   * holds: Yoga would give it all the height there is, a whole list on a page that scrolls.
   */
  fills?: boolean;
  children: ReactNode;
  /** Of the place itself. Its alignment is also that of a look before of another size. */
  style?: StyleProp<ViewStyle>;
};

/**
 * What changes look in its place (fluid-changes design D4): the new one is there at once for VoiceOver, for
 * the touch and for the layout; the one before fades over it, at the size it had. Drawn again with the
 * same `face`, it does not move. Never around glass. At once with reduced motion.
 */
export function Turned({ face, solid = false, fills = false, children, style }: Props) {
  const reducedMotion = useReducedMotion();
  const [shown, setShown] = useState({ face, turn: 0, leaving: false });
  if (shown.face !== face) {
    setShown({ face, turn: shown.turn + 1, leaving: !reducedMotion });
  }
  const { turn, leaving } = shown;
  const onGone = () => setShown((now) => (now.turn === turn ? { ...now, leaving: false } : now));
  return (
    <View style={style}>
      <Face key={turn} comes={leaving && !solid} fills={fills}>
        {children}
      </Face>
      {leaving ? (
        <Face key={turn - 1} onGone={onGone} fills={fills}>
          {children}
        </Face>
      ) : null}
    </View>
  );
}

/** What leaves is not drawn again: it stays as it was. */
const Held = memo(
  ({ children }: { held: boolean; children: ReactNode }) => children,
  (_, next) => next.held,
);
Held.displayName = 'Held';

type FaceProps = {
  /** Drawn for the first time, it fades in. */
  comes?: boolean;
  /** It leaves, and this once it is unseen. */
  onGone?: () => void;
  fills: boolean;
  children: ReactNode;
};

/** Mounted once for each look, so that the one that leaves is the very one that was there. */
function Face({ comes = false, onGone, fills, children }: FaceProps) {
  const leaves = onGone !== undefined;
  const opacity = useSharedValue(comes ? 0 : 1);
  const size = useRef<{ width: number; height: number } | null>(null);
  /** The size it had, once it leaves: a text would otherwise be broken anew in the room of the next. */
  const [had, setHad] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (leaves) {
      setHad(size.current);
    }
    if (leaves || comes) {
      opacity.set(
        withTiming(leaves ? 0 : 1, timingOf('turn'), (finished) => {
          if (finished && onGone) {
            scheduleOnRN(onGone);
          }
        }),
      );
    }
    // Told once for each way: another `onGone` does not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaves]);
  const fading = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View
      testID={leaves ? 'turned-leaves' : 'turned'}
      onLayout={({ nativeEvent: { layout } }) => {
        if (!leaves) {
          size.current = { width: layout.width, height: layout.height };
        }
      }}
      pointerEvents={leaves ? 'none' : 'auto'}
      accessibilityElementsHidden={leaves}
      style={[
        fills ? styles.fills : styles.face,
        leaves && (had === null ? StyleSheet.absoluteFill : [styles.over, had]),
        fading,
      ]}
    >
      <Held held={leaves}>{children}</Held>
    </Animated.View>
  );
}

type GroundProps = {
  face: string | number | boolean;
  colour: string;
  radius: number;
};

/** The surface of a control, that turns to another colour under what is written on it. */
export function TurnedGround({ face, colour, radius }: GroundProps) {
  return (
    <Turned face={face} solid fills style={StyleSheet.absoluteFill}>
      <View style={[styles.ground, { borderRadius: radius, backgroundColor: colour }]} />
    </Turned>
  );
}

const styles = StyleSheet.create({
  face: {
    flexShrink: 1,
  },
  fills: {
    flexGrow: 1,
  },
  over: {
    position: 'absolute',
  },
  ground: {
    flexGrow: 1,
  },
});
