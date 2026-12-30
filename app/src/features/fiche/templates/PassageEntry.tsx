import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { MarginStroke } from '@/ui/art/MarginStroke';
import { menuAccessibility } from '@/ui/menuAccessibility';
import { Fold } from '@/ui/motion/Fold';
import { MakesWay } from '@/ui/motion/MakesWay';
import { entranceOf } from '@/ui/motion/movements';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { focusLater } from '@/ui/useFocusWhen';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { AnchorsContext, useTitleOf } from '../Anchor';
import type { LiftableRow, PassageRow } from '../editing/passageRows';
import {
  PassagesContext,
  spokenKeyOf,
  type FreedRoom,
  type PassageMove,
  type Passages,
} from '../editing/passagesContext';
import { useLiveOf } from '../live';
import { passageTexts } from '../texts';

const isLiftable = (row: PassageRow): row is LiftableRow => row.id !== null;

/** What a touch does with this line, and the line; null when nothing is done with it. */
export function usePassage(row: PassageRow): { passages: Passages; row: LiftableRow } | null {
  const passages = useContext(PassagesContext);
  return passages !== null && isLiftable(row) ? { passages, row } : null;
}

/** How many times it was kept here: another one draws its stroke again, one of another passage does not. */
export function useKept(passages: Passages, id: string): number {
  const now = useLiveOf(passages.moved, (move) => (isOf(move, id, 'kept') ? move.run : 0));
  const [last, setLast] = useState(now);
  if (now !== 0 && now !== last) {
    setLast(now);
  }
  return now === 0 ? last : now;
}

/** `useKept` of the line that is drawn, for what is in it: one that listens is enough. */
export const KeptContext = createContext(0);

const isOf = (
  move: PassageMove | null,
  id: string,
  done: PassageMove['done'],
): move is PassageMove => move !== null && move.id === id && move.done === done;

type Props = {
  row: PassageRow;
  /** What it is drawn in, its mark and its box with it. */
  children: ReactNode;
  /** How far the margin of the page is past the one of this line, in points. */
  aside?: number;
  /** Of the whole line, whatever is in it: the hairline above it. */
  style?: StyleProp<ViewStyle>;
};

/**
 * A line of a fiche (fiche-passages design D11): what its template draws, a stroke in the margin once its
 * words are the user's, or « Passage retiré » in its place. Nothing around one that cannot be lifted.
 */
export function PassageEntry({ row, children, aside, style }: Props) {
  const passage = usePassage(row);
  if (passage === null) {
    return row.entry === null ? null : style === undefined ? (
      children
    ) : (
      <View style={style}>{children}</View>
    );
  }
  return (
    <Pushed {...passage} style={style}>
      {row.entry === null ? (
        <Replacing {...passage}>
          <RemovedLine {...passage} />
        </Replacing>
      ) : (
        <Line {...passage} aside={aside}>
          {children}
        </Line>
      )}
    </Pushed>
  );
}

type PushedProps = Pick<LineProps, 'passages' | 'row' | 'children'> & Pick<Props, 'style'>;

/** What comes back above it pushes it: it goes to its new place, where it is laid out already. */
function Pushed({ passages, row, style, children }: PushedProps) {
  const { ways, boxes, room } = passages;
  const { id } = row;
  const box = useCallback(
    (view: ViewInstance | null) => {
      if (view === null) {
        boxes.delete(id);
      } else {
        boxes.set(id, view);
      }
    },
    [boxes, id],
  );
  const freed = useSyncExternalStore(room.subscribe, () => {
    const now = room.get();
    return now?.host === id ? now : null;
  });
  const way = useSyncExternalStore(ways.subscribe, () => ways.get().get(row.id) ?? null);
  return (
    <MakesWay ref={box} testID="passage-line" way={way} pace="makeWay" style={style}>
      {children}
      {/* Its own is told before it leaves: its words still take it. */}
      {freed === null || (freed.of === id && row.entry !== null) ? null : (
        <Freed key={freed.of} freed={freed} onGone={() => room.set(null)} />
      )}
    </MakesWay>
  );
}

/** What a line that is gone took, that folds: what is under it, in its list and after, comes up with it. */
function Freed({ freed, onGone }: { freed: FreedRoom; onGone: () => void }) {
  const [open, setOpen] = useState(true);
  // Drawn as high as the line once, then folded.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the second drawing is the point
  useLayoutEffect(() => setOpen(false), []);
  return (
    <Fold
      testID="passage-freed"
      open={open}
      onSettled={(isOpen) => (isOpen ? undefined : onGone())}
    >
      <View style={{ height: freed.space }} />
    </Fold>
  );
}

type LineProps = { passages: Passages; row: LiftableRow; aside?: number; children: ReactNode };

function Line({ passages, row, aside, children }: LineProps) {
  const kept = useKept(passages, row.id);
  return (
    <Arrival passages={passages} id={row.id} done="restored">
      <KeptContext.Provider value={kept}>{children}</KeptContext.Provider>
      {row.changed === null && row.mine === null ? null : (
        <MarginStroke key={kept} draws={kept > 0} aside={aside} />
      )}
    </Arrival>
  );
}

type ArrivalProps = {
  passages: Passages;
  id: string;
  /** The gesture that brings it. */
  done: PassageMove['done'];
  children: ReactNode;
};

/** Around what a gesture may have just put there. Decided once: nothing around what was there. */
export function Arrival({ passages, id, done, children }: ArrivalProps) {
  const [arrives] = useState(() => isOf(passages.moved.get(), id, done));
  return arrives ? (
    <Arriving passages={passages} id={id}>
      {children}
    </Arriving>
  ) : (
    children
  );
}

/** It comes in, and VoiceOver goes to it: what it was on is gone. */
function Arriving({ passages, id, children }: Omit<ArrivalProps, 'done'>) {
  const anchors = useContext(AnchorsContext);
  const reducedMotion = useReducedMotion();
  // Made once: given again, it would play again.
  const [entering] = useState(() => entranceOf('content', 0, reducedMotion));
  useEffect(
    () => focusLater(() => anchors?.titleOf(spokenKeyOf(id)) ?? anchors?.titleOf(id) ?? null),
    [anchors, id],
  );
  // Before iOS shows it: what it pushed is not seen at its new place first.
  useLayoutEffect(() => passages.laidOut(id), [passages, id]);
  return <Animated.View style={entering}>{children}</Animated.View>;
}

/** The hairline that stands for the words taken away, in points. */
const HAIRLINE = 28;

/** « Passage retiré » unfolds as the words it stands for fold: a line of text is less high than it. */
function Replacing({ passages, row, children }: Pick<LineProps, 'passages' | 'row' | 'children'>) {
  const [comes] = useState(() => isOf(passages.moved.get(), row.id, 'removed'));
  return (
    <Fold testID="passage-removed" open appears={comes}>
      {children}
    </Fold>
  );
}

/** « Passage retiré », as high as a target, and « Remettre »: one view for VoiceOver, with its action. */
function RemovedLine({ passages, row }: { passages: Passages; row: LiftableRow }) {
  const { colors, sizes, spacing } = useTheme();
  const restore = () => passages.restore(row);
  return (
    <Arrival passages={passages} id={row.id} done="removed">
      <View
        ref={useTitleOf(row.id)}
        accessible
        accessibilityLabel={passageTexts.removed}
        {...menuAccessibility([{ key: 'back', title: passageTexts.putBack, onPress: restore }])}
        style={[styles.removed, { columnGap: spacing.sm, minHeight: sizes.target }]}
      >
        <View
          style={{
            width: HAIRLINE,
            height: StyleSheet.hairlineWidth,
            backgroundColor: colors.textMuted,
          }}
        />
        <ThemedText size="callout" color="textMuted">
          {passageTexts.removed}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          onPress={restore}
          hitSlop={{ left: spacing.sm, right: spacing.lg }}
          style={({ pressed }) => [
            styles.back,
            { minHeight: sizes.target, minWidth: sizes.target, opacity: pressed ? 0.6 : 1 },
          ]}
        >
          <ThemedText size="callout" weight="semibold" color="accent">
            {passageTexts.putBack}
          </ThemedText>
        </Pressable>
      </View>
    </Arrival>
  );
}

const styles = StyleSheet.create({
  // « Remettre » goes under its words where a line does not hold both.
  removed: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  back: {
    justifyContent: 'center',
  },
});
