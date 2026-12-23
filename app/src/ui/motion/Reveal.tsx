import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  AppState,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { entrances, timingOf } from './movements';
import type { ScrollDistance } from './scroll';

/** Above this speed, in points a millisecond, a part crosses the screen while it enters. */
const TOO_FAST = 1.5;

const { movement: MOVEMENT, rise: RISE } = entrances.firstReading;

/** What the user sees of a scroll view, and where its parts are counted from. */
export type VisibleArea = {
  /** Where the column of the parts starts in the content. */
  top: number;
  /** The visible height: the scroll view's, without what the bars cover. */
  height: number;
  /** What the bars at the bottom cover, and let through: their glass shows the text behind them. */
  under: number;
};

/** Where a part is in its column. */
type Place = { y: number; height: number };

/** What moves a part, on the UI thread. */
type Part = {
  /** How far from its top the screen is when the top of the part comes into view. */
  showsAt: SharedValue<number>;
  waits: SharedValue<boolean>;
  /** From 0, hidden, to 1, at its place: the default. */
  entered: SharedValue<number>;
};

export type Reveals = {
  position: ScrollDistance;
  /** How far the screen was from its top when it last stopped, as JavaScript was told. */
  stoppedAt: ScrollDistance;
  /** The parts tell where they are, each time they are laid out. */
  placed: (part: Part, place: Place) => void;
  /** What the user sees, each time the screen is laid out. */
  measure: (area: VisibleArea) => void;
  /** The user scrolls: what is not hidden yet never is. */
  touch: () => void;
  /**
   * A finger lets the screen go, or it stops, `distance` points from its top. What the user passed is
   * at its place, even if iOS told Reanimated nothing of the scroll.
   */
  stopped: (distance: number) => void;
  /** Every part at its place, for good. Before any scroll by the app. */
  settle: () => void;
};

/** Outside React: where a part is, and whether it waits, draw nothing. */
function createReveals(position: ScrollDistance, stoppedAt: SharedValue<number>) {
  const places = new Map<Part, Place>();
  /** Those decided for: once each, at the opening. */
  const decided = new Set<Part>();
  let area: VisibleArea | null = null;
  /** Parts are hidden between the answer of iOS on VoiceOver and the first scroll. */
  let phase: 'asking' | 'opening' | 'over' = 'asking';

  const look = ({ y, height }: Place, part: Part) => {
    if (area === null) {
      return;
    }
    const showsAt = area.top + y - area.height;
    part.showsAt.set(showsAt);
    if (decided.has(part) || phase !== 'opening') {
      return;
    }
    decided.add(part);
    // A part behind the bars at the bottom shows: it would go away under the eyes.
    if (showsAt >= area.under && height <= area.height) {
      part.entered.set(0);
      part.waits.set(true);
    }
  };

  return {
    position,
    stoppedAt,
    /** VoiceOver does not run. */
    allow: () => {
      if (phase === 'asking') {
        phase = 'opening';
        places.forEach(look);
      }
    },
    placed: (part: Part, place: Place) => {
      places.set(part, place);
      look(place, part);
    },
    measure: (given: VisibleArea) => {
      area = given;
      places.forEach(look);
    },
    touch: () => {
      phase = 'over';
    },
    // One write a gesture: each part that still waits compares it on the UI thread.
    stopped: (distance: number) => stoppedAt.set(distance),
    settle: () => {
      phase = 'over';
      places.forEach((_place, { waits, entered }) => {
        waits.set(false);
        entered.set(1);
      });
    },
  };
}

/**
 * What the parts of a screen need to enter once each, when the user first scrolls to them
 * (fiche-redesign design D6): to give to `RevealScope`, or null for a screen already read. Visible is
 * the default: a part is hidden only when, at the opening, it was laid out wholly below the visible
 * area and is no taller than it, before any scroll, and neither with reduced motion nor with
 * VoiceOver. The screen says when it is laid out (`measure`), when a finger takes it (`touch`), where
 * it is let go or stops (`stopped`), and calls `settle` before it scrolls itself.
 */
export function useReveals(position: ScrollDistance): Reveals {
  const reducedMotion = useReducedMotion();
  const stoppedAt = useSharedValue(0);
  const [reveals] = useState(() => createReveals(position, stoppedAt));

  useEffect(() => {
    if (reducedMotion) {
      reveals.settle();
    }
  }, [reveals, reducedMotion]);

  useEffect(() => {
    const tell = (running: boolean) => (running ? reveals.settle() : reveals.allow());
    const voiceOver = AccessibilityInfo.addEventListener('screenReaderChanged', tell);
    // Not known: nothing is hidden.
    AccessibilityInfo.isScreenReaderEnabled().then(tell, () => undefined);
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        reveals.settle();
      }
    });
    return () => {
      voiceOver.remove();
      app.remove();
    };
  }, [reveals]);

  return reveals;
}

const RevealsContext = createContext<Reveals | null>(null);

/** Around the parts of a screen that enter as it is scrolled; null: they are simply there. */
export const RevealScope = RevealsContext.Provider;

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * A part that rises into place and fades in when the user first scrolls to it, once; outside a
 * `RevealScope`, it is simply there. Its parent is the column `VisibleArea.top` tells.
 */
export function Reveal(props: Props) {
  const reveals = useContext(RevealsContext);
  return reveals === null ? <View {...props} /> : <Revealed reveals={reveals} {...props} />;
}

function Revealed({ reveals, children, style, onLayout, ...props }: Props & { reveals: Reveals }) {
  const { position, stoppedAt } = reveals;
  const showsAt = useSharedValue(0);
  const waits = useSharedValue(false);
  const entered = useSharedValue(1);
  const [part] = useState<Part>(() => ({ showsAt, waits, entered }));
  const [enter] = useState(() => timingOf(MOVEMENT));
  useAnimatedReaction(
    () =>
      waits.get()
        ? {
            into: position.get() - showsAt.get(),
            passed: stoppedAt.get() > showsAt.get(),
            at: performance.now(),
          }
        : null,
    (now, before) => {
      if (now === null || (now.into <= 0 && !now.passed)) {
        return;
      }
      waits.set(false);
      // Passed without being seen to come, hidden while the user was already there, or brought by a
      // scroll it cannot follow.
      const there =
        now.passed ||
        before === null ||
        Math.abs(now.into - before.into) > TOO_FAST * (now.at - before.at);
      entered.set(there ? 1 : withTiming(1, enter));
    },
  );
  const revealed = useAnimatedStyle(() => ({
    opacity: entered.get(),
    transform: [{ translateY: (1 - entered.get()) * RISE }],
  }));

  return (
    <Animated.View
      {...props}
      style={[style, revealed]}
      onLayout={(event) => {
        const { y, height } = event.nativeEvent.layout;
        reveals.placed(part, { y, height });
        onLayout?.(event);
      }}
    >
      {children}
    </Animated.View>
  );
}
