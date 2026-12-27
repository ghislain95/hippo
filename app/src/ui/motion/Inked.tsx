import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { useWindowDimensions, View, type ViewProps } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { inkOf, reachedOf, WHOLE_FROM } from './ink';
import { timingOf } from './movements';
import {
  ColumnContext,
  createColumn,
  Reveal,
  RevealsContext,
  usePart,
  type Column,
  type Part,
  type Place,
  type Reveals,
} from './Reveal';
import type { ScrollDistance } from './scroll';

/** What the paragraphs of a page follow. */
type Page = {
  /** How far it was ever scrolled, on the UI thread: it only grows, so that no ink is ever lost. */
  farthest: ScrollDistance;
  /** How far the top of a paragraph goes up before it is whole, in points. */
  room: number;
};

const PageContext = createContext<Page | null>(null);

/**
 * Around the sections of a page whose paragraphs take their ink the first time they are reached
 * (living-fiche design D1), in the `RevealScope` that says when; null: they have all of it.
 */
export function InkScope({
  position,
  children,
}: {
  position: ScrollDistance | null;
  children: ReactNode;
}) {
  return position === null ? children : <Inking position={position}>{children}</Inking>;
}

function Inking({ position, children }: { position: ScrollDistance; children: ReactNode }) {
  const { height } = useWindowDimensions();
  /** Its last answer, which it alone reads: derived, so that what reads the answer comes after it. */
  const was = useSharedValue(Number.NEGATIVE_INFINITY);
  const shown = useDerivedValue(() => {
    const now = Math.max(position.get(), was.get());
    was.set(now);
    return now;
  });
  // Reanimated's own never changes; its mock gives another one at each drawing.
  const [farthest] = useState<ScrollDistance>(shown);
  const page = useMemo(() => ({ farthest, room: WHOLE_FROM * height }), [farthest, height]);
  return <PageContext.Provider value={page}>{children}</PageContext.Provider>;
}

/** The paragraphs of a section, outside React: where they are draws nothing. */
type Section = {
  /** Where it is, for those in it. */
  column: Column;
  placed: (part: Part, place: Place, column: Column | null) => void;
  /** Itself, or a column in it, is laid out elsewhere: its own paragraphs with it, and no other. */
  moved: () => void;
};

function createSection(reveals: Reveals, parent: Column | null): Section {
  const paragraphs = new Map<Part, [Place, Column | null]>();
  return {
    column: createColumn(parent),
    placed: (part, place, column) => {
      paragraphs.set(part, [place, column]);
      reveals.placed(part, place, column);
    },
    moved: () => paragraphs.forEach(([place, column], part) => reveals.placed(part, place, column)),
  };
}

/** What a paragraph knows of the section it is in. */
type Ink = { section: Section; reached: ScrollDistance; room: number };

const InkContext = createContext<Ink | null>(null);

/**
 * A `Reveal` whose paragraphs, each in an `Inked`, take their ink one after the other. Outside an
 * `InkScope`, or where nothing enters, a `Reveal` like any other.
 */
export function InkedReveal(props: ComponentProps<typeof Reveal>) {
  const page = useContext(PageContext);
  const reveals = useContext(RevealsContext);
  return page === null || !reveals?.enters ? (
    <Reveal {...props} />
  ) : (
    <InkedSection {...props} page={page} reveals={reveals} />
  );
}

function InkedSection({
  page,
  reveals,
  children,
  onLayout,
  ...props
}: ComponentProps<typeof Reveal> & { page: Page; reveals: Reveals }) {
  const parent = useContext(ColumnContext);
  const [section] = useState(() => createSection(reveals, parent));
  const height = useSharedValue(0);
  return (
    <Reveal
      {...props}
      onLayout={(event) => {
        const { layout } = event.nativeEvent;
        height.set(layout.height);
        section.column.moved(layout.y);
        section.moved();
        onLayout?.(event);
      }}
    >
      <ColumnContext.Provider value={section.column}>
        <Reached page={page} section={section} height={height}>
          {children}
        </Reached>
      </ColumnContext.Provider>
    </Reveal>
  );
}

/** One function an image for the whole section, and none for its paragraphs while it is not crossed. */
function Reached({
  page: { farthest, room },
  section,
  height,
  children,
}: {
  page: Page;
  section: Section;
  height: ScrollDistance;
  children: ReactNode;
}) {
  const part = usePart();
  const reached = useDerivedValue(() => {
    const from = part === null ? Number.NaN : part.showsAt.get();
    return reachedOf(farthest.get(), from, from + height.get() + room);
  });
  const [told] = useState<ScrollDistance>(reached);
  const ink = useMemo(() => ({ section, reached: told, room }), [section, told, room]);
  return <InkContext.Provider value={ink}>{children}</InkContext.Provider>;
}

/**
 * A view between an `InkedReveal` and its paragraphs, a list or a box: they are laid out in it. Every view
 * between the two must be one.
 */
export function InkedColumn({ onLayout, ...props }: ViewProps) {
  const ink = useContext(InkContext);
  const parent = useContext(ColumnContext);
  const [column] = useState(() => createColumn(parent));
  if (ink === null) {
    return <View {...props} onLayout={onLayout} />;
  }
  return (
    <ColumnContext.Provider value={column}>
      <View
        {...props}
        collapsable={false}
        onLayout={(event) => {
          column.moved(event.nativeEvent.layout.y);
          ink.section.moved();
          onLayout?.(event);
        }}
      />
    </ColumnContext.Provider>
  );
}

/**
 * A paragraph of an `InkedReveal`: pale until the user first scrolls to it, it then takes its ink, by
 * itself or as fast as the finger goes, and keeps it. By its opacity alone: it does not move, and is as
 * high with it as without. It is whole wherever a `Reveal` would simply be there, and by the same rules;
 * outside an `InkedReveal` nothing is around what it holds.
 */
export function Inked({ children }: { children: ReactNode }) {
  const ink = useContext(InkContext);
  return ink === null ? children : <Paragraph {...ink}>{children}</Paragraph>;
}

function Paragraph({ section, reached, room, children }: Ink & { children: ReactNode }) {
  const column = useContext(ColumnContext);
  const reveals = useContext(RevealsContext);
  const stoppedAt = reveals?.stoppedAt ?? null;
  const showsAt = useSharedValue(Number.NaN);
  const waits = useSharedValue(false);
  const entered = useSharedValue(1);
  const [part] = useState<Part>(() => ({ showsAt, waits, entered }));
  const [takes] = useState(() => timingOf('ink'));
  useAnimatedReaction(
    () =>
      waits.get()
        ? {
            reached: reached.get() > showsAt.get(),
            // A net: iOS told Reanimated nothing of the scroll.
            passed: stoppedAt !== null && stoppedAt.get() > showsAt.get(),
          }
        : null,
    (now, before) => {
      if (now === null || !(now.reached || now.passed)) {
        return;
      }
      waits.set(false);
      // Hidden while the user was already there, it is there.
      entered.set(now.reached && before !== null ? withTiming(1, takes) : 1);
    },
  );
  const inked = useAnimatedStyle(() => ({
    opacity: inkOf(entered.get(), reached.get() - showsAt.get(), room),
  }));
  return (
    <Animated.View
      testID="inked"
      style={inked}
      onLayout={({ nativeEvent: { layout } }) =>
        section.placed(part, { y: layout.y, height: layout.height }, column)
      }
    >
      {children}
    </Animated.View>
  );
}
