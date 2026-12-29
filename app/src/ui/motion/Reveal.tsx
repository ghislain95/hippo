import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  AccessibilityInfo,
  AppState,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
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
export type Place = { y: number; height: number };

/** A column inside the one of the screen (`RevealColumn`, `InkedColumn`). */
export type Column = {
  /** How far down the column of the screen it starts; null until it is laid out. */
  top: () => number | null;
  moved: (y: number) => void;
};

/** Outside React, as what follows. */
export function createColumn(parent: Column | null): Column {
  let own: number | null = null;
  return {
    top: () => {
      const above = parent === null ? 0 : parent.top();
      return own === null || above === null ? null : above + own;
    },
    moved: (y) => {
      own = y;
    },
  };
}

/** A view that is followed and never hidden (`usePlaceInPage`). */
type Followed = {
  /** How far down the content it starts; not a number until it is laid out, and the columns around it. */
  top: SharedValue<number>;
  /** How many of the followed views are above it. */
  rank: SharedValue<number>;
  place: Column;
};

/** What moves a part, on the UI thread. */
export type Part = {
  /**
   * How far from its top the screen is when the top of the part comes into view; not a number until it
   * is laid out.
   */
  showsAt: SharedValue<number>;
  waits: SharedValue<boolean>;
  /** From 0, hidden, to 1, at its place: the default. */
  entered: SharedValue<number>;
};

export type Reveals = {
  position: ScrollDistance;
  /** Its parts enter; false, they are simply there, and only what follows its own place is told it. */
  enters: boolean;
  /** How far the screen was from its top when it last stopped, as JavaScript was told. */
  stoppedAt: ScrollDistance;
  /** The parts tell where they are, each time they are laid out, and in which column of the screen's. */
  placed: (part: Part, place: Place, column?: Column | null) => void;
  /** The same, of a view that is never hidden (`useStillPart`). */
  placedStill: (part: Part, place: Place, column: Column | null) => void;
  /** A column inside the one of the screen is laid out elsewhere: its parts with it. */
  columnMoved: () => void;
  /** To tell a view where it is in the content, until the function it gives back is called. */
  follow: (view: Followed) => () => void;
  /** One of them is laid out: the others with it, for their ranks. */
  find: () => void;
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
function createReveals(position: ScrollDistance, stoppedAt: SharedValue<number>, enters: boolean) {
  const places = new Map<Part, Place & { column: Column | null }>();
  const followed = new Set<Followed>();
  /** Those decided for: once each, at the opening. */
  const decided = new Set<Part>();
  let area: VisibleArea | null = null;
  /** Parts are hidden between the answer of iOS on VoiceOver and the first scroll. */
  let phase: 'asking' | 'opening' | 'over' = 'asking';

  const look = ({ y, height, column }: Place & { column: Column | null }, part: Part) => {
    const top = column === null ? 0 : column.top();
    if (area === null || top === null) {
      return;
    }
    const showsAt = area.top + top + y - area.height;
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

  /** Where the followed views are now, from top to bottom: one that comes or goes changes the ranks. */
  const find = () => {
    [...followed]
      .flatMap((view) => {
        const top = view.place.top();
        return area === null || top === null ? [] : [{ view, top: area.top + top }];
      })
      .sort((a, b) => a.top - b.top)
      .forEach(({ view, top }, rank) => {
        view.top.set(top);
        view.rank.set(rank);
      });
  };
  const lookAgain = () => {
    places.forEach(look);
    find();
  };

  const placed = (part: Part, place: Place, column: Column | null = null) => {
    const at = { ...place, column };
    places.set(part, at);
    look(at, part);
  };

  return {
    position,
    enters,
    stoppedAt,
    /** VoiceOver does not run. */
    allow: () => {
      if (phase === 'asking') {
        phase = 'opening';
        places.forEach(look);
      }
    },
    placed,
    placedStill: (part: Part, place: Place, column: Column | null) => {
      decided.add(part);
      placed(part, place, column);
    },
    columnMoved: lookAgain,
    find,
    follow: (view: Followed) => {
      followed.add(view);
      find();
      return () => {
        followed.delete(view);
        find();
      };
    },
    measure: (given: VisibleArea) => {
      area = given;
      lookAgain();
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
 * What the parts of a screen need to enter once each, when the user first scrolls to them (fiche-redesign
 * design D6): to give to `RevealScope`, whose `enters` is false for a screen already read. Visible is the
 * default: a part is hidden only when, at the opening, it was laid out wholly below the visible area and
 * is no taller than it, before any scroll, and neither with reduced motion nor with VoiceOver. The screen
 * says when it is laid out (`measure`), when a finger takes it (`touch`), where it is let go or stops
 * (`stopped`), and calls `settle` before it scrolls itself. `enters` false, for good: nothing is ever
 * hidden, and the page only says where it is to what follows its own place (`useComingIn`).
 */
export function useReveals(position: ScrollDistance, enters = true): Reveals {
  const reducedMotion = useReducedMotion();
  const stoppedAt = useSharedValue(0);
  const [reveals] = useState(() => createReveals(position, stoppedAt, enters));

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

/** For a brick that has its own parts (`Inked`). */
export const RevealsContext = createContext<Reveals | null>(null);

type ScopeProps = { value: Reveals | null; enters?: boolean; children: ReactNode };

/**
 * Around the parts of a screen that enter as it is scrolled; null: they are simply there. `enters` false,
 * for a screen that knows it only once its content has come, as `useReveals` has it from the start.
 */
export function RevealScope({ value, enters = true, children }: ScopeProps) {
  const reveals = useMemo(
    () => (value === null || enters ? value : { ...value, enters: false }),
    [value, enters],
  );
  return <RevealsContext.Provider value={reveals}>{children}</RevealsContext.Provider>;
}

/** The column that this is in; null in the one of the screen. */
export const ColumnContext = createContext<Column | null>(null);

/**
 * A view inside the column of the screen whose own children are parts, or hold such a view: the parts
 * are then counted from the column of the screen. Every view between the two must be one: a part
 * would enter too early below one that is not.
 */
export function RevealColumn({ onLayout, ...props }: ViewProps) {
  const reveals = useContext(RevealsContext);
  const parent = useContext(ColumnContext);
  const [column] = useState(() => createColumn(parent));
  return (
    <ColumnContext.Provider value={column}>
      <View
        // At each image that something moves in, React Native compares what the page holds, down to the
        // first view that keeps its content to itself: not every block with it.
        collapsable={false}
        {...props}
        onLayout={(event) => {
          column.moved(event.nativeEvent.layout.y);
          reveals?.columnMoved();
          onLayout?.(event);
        }}
      />
    </ColumnContext.Provider>
  );
}

/**
 * Where a view is in the content of a screen, on the UI thread, and its rank among those that ask, from
 * the top: for what is drawn there as the screen is scrolled (`ui/art/InkThread`). `onLayout` goes to
 * the view, whose parent is the one of a part (`Reveal`). It is never hidden.
 */
export function usePlaceInPage(): Pick<Followed, 'top' | 'rank'> & Pick<ViewProps, 'onLayout'> {
  const reveals = useContext(RevealsContext);
  const column = useContext(ColumnContext);
  const top = useSharedValue(Number.NaN);
  const rank = useSharedValue(0);
  const [view] = useState<Followed>(() => ({ top, rank, place: createColumn(column) }));
  useEffect(() => reveals?.follow(view), [reveals, view]);
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      view.place.moved(event.nativeEvent.layout.y);
      reveals?.find();
    },
    [reveals, view],
  );
  return { top: view.top, rank: view.rank, onLayout };
}

/**
 * How far a view has come into a page over its lower edge, in points, on the UI thread: less than 0 while
 * it is under it, not a number until it is laid out, null outside a `RevealScope`. For what follows its
 * own place on the screen (`useTide`). `onLayout` goes to the view, whose parent is the one of a part
 * (`Reveal`). It is never hidden.
 */
export function useComingIn(): { into: ScrollDistance | null } & Pick<ViewProps, 'onLayout'> {
  const reveals = useContext(RevealsContext);
  const { showsAt, onLayout } = useStillPart(reveals);
  const position = reveals === null ? null : reveals.position;
  const told = useDerivedValue(() => (position === null ? 0 : position.get()) - showsAt.get());
  // Reanimated's own never changes; its mock gives another one at each drawing.
  const [into] = useState<ScrollDistance>(told);
  return { into: reveals === null ? null : into, onLayout };
}

/** When the top of a view that is never hidden comes into view; `onLayout` goes to the view. */
function useStillPart(reveals: Reveals | null) {
  const column = useContext(ColumnContext);
  const showsAt = useSharedValue(Number.NaN);
  const waits = useSharedValue(false);
  const entered = useSharedValue(1);
  const [part] = useState<Part>(() => ({ showsAt, waits, entered }));
  const onLayout = useCallback(
    ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      reveals?.placedStill(part, { y: layout.y, height: layout.height }, column),
    [reveals, part, column],
  );
  return { showsAt: part.showsAt, onLayout };
}

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/** What a part tells what is in it. */
export type PartPlace = {
  /** When its top comes into view (`Part`). */
  showsAt: Pick<SharedValue<number>, 'get'>;
  /** How far it has entered; null where parts do not. */
  entered: Pick<SharedValue<number>, 'get'> | null;
};

const PartContext = createContext<PartPlace | null>(null);

/**
 * The part that this is in, on the UI thread, for what follows it: its title (`Title`) and the stroke
 * under it (`ui/art/InkStroke`). Null outside any, and outside a `RevealScope`.
 */
export const usePart = () => useContext(PartContext);

/**
 * A part that rises into place and fades in when the user first scrolls to it, once; outside a
 * `RevealScope`, or in one whose parts do not enter, it is simply there. Its parent is the column
 * `VisibleArea.top` tells, or a `RevealColumn` in it.
 */
export function Reveal(props: Props) {
  const reveals = useContext(RevealsContext);
  if (reveals === null) {
    return <View {...props} />;
  }
  return reveals.enters ? (
    <Revealed reveals={reveals} {...props} />
  ) : (
    <Placed reveals={reveals} {...props} />
  );
}

/** Simply there: it only tells where it is, to what follows its place (the stroke under its title). */
function Placed({ reveals, children, onLayout, ...props }: Props & { reveals: Reveals }) {
  const { showsAt, onLayout: placed } = useStillPart(reveals);
  const part = useMemo<PartPlace>(() => ({ showsAt, entered: null }), [showsAt]);
  return (
    <View
      {...props}
      // It keeps its content to itself, as a part that enters: a stroke that moves elsewhere on the page
      // does not make iOS look into it.
      collapsable={false}
      onLayout={(event) => {
        placed(event);
        onLayout?.(event);
      }}
    >
      <PartContext.Provider value={part}>{children}</PartContext.Provider>
    </View>
  );
}

function Revealed({ reveals, children, style, onLayout, ...props }: Props & { reveals: Reveals }) {
  const { position, stoppedAt } = reveals;
  const column = useContext(ColumnContext);
  // Not a number until it is laid out: what is drawn by its place then knows that it has none.
  const showsAt = useSharedValue(Number.NaN);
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
        reveals.placed(part, { y, height }, column);
        onLayout?.(event);
      }}
    >
      <PartContext.Provider value={part}>{children}</PartContext.Provider>
    </Animated.View>
  );
}
