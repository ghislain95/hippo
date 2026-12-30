import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';

import { Fold } from '@/ui/motion/Fold';
import { useFoldedRows, type FoldedRow } from '@/ui/motion/foldedRows';

import type { Lines } from './lines';

type Raise = NonNullable<ReturnType<Lines['of']>>['raise'];

const RaiseContext = createContext<Raise>(() => undefined);

/** Puts the line of an edition that this is in over the lines beside it (`Lines`). */
export const useRaise = () => useContext(RaiseContext);

const keyOf = (row: ReactElement) => String(row.key);

/**
 * The lines of a section of an edition: one that is dismissed folds in its place once it has slid out, and
 * one that comes, or is put back, unfolds in its own. As `FoldRows`, but a line can come over the others.
 * `still`, under its open cards: they bring the list to a line, whose place is then the one it has.
 */
export function StoryRows({ still, children }: { still: boolean; children: ReactNode }) {
  const items = useMemo(() => Children.toArray(children).filter(isValidElement), [children]);
  const { rows, settled } = useFoldedRows(items, keyOf, { still });
  return rows.map((row) => (
    <FoldedLine
      key={row.key}
      row={row}
      still={still}
      onSettled={(open) => settled(row.key, open)}
    />
  ));
}

type LineProps = {
  row: FoldedRow<ReactElement>;
  still: boolean;
  onSettled: (open: boolean) => void;
};

function FoldedLine({ row: { item, open, appears }, still, onSettled }: LineProps) {
  const [over, raise] = useState(false);
  return (
    <RaiseContext.Provider value={raise}>
      <View testID="story-line" collapsable={false} style={over ? styles.over : null}>
        <Fold testID="story-fold" open={open} appears={appears} still={still} onSettled={onSettled}>
          {item}
        </Fold>
      </View>
    </RaiseContext.Provider>
  );
}

const styles = StyleSheet.create({
  // The lines beside it are opaque, and would hide the outline that leaves it.
  over: {
    zIndex: 1,
  },
});
