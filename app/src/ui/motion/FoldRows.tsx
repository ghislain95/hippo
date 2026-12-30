import { Children, isValidElement, useMemo, type ReactElement, type ReactNode } from 'react';

import { Fold } from './Fold';
import { useFoldedRows } from './foldedRows';

type Props = {
  /** Each with its own key: a row that changes key is one that leaves and one that comes. */
  children: ReactNode;
  /** The `gap` of the parent of the rows, which are its own children. */
  gap?: number;
  /** How far the shadow of a row goes, in points. */
  bleed?: number;
  /** The rows of now take the place of the others at once: another list, not another row. */
  still?: boolean;
};

const keyOf = (row: ReactElement) => String(row.key);

/**
 * Rows of which one that leaves folds in its place, and one that comes unfolds in its own, those below
 * following (fluid-changes design D3). What is there at the first drawing is simply there. For a list that
 * draws only what is in sight, `useFoldedRows`.
 */
export function FoldRows({ children, gap, bleed, still = false }: Props) {
  const items = useMemo(() => Children.toArray(children).filter(isValidElement), [children]);
  const { rows, settled } = useFoldedRows(items, keyOf, { still });
  return rows.map(({ key, item, open, appears }) => (
    <Fold
      key={key}
      testID="fold-row"
      open={open}
      appears={appears}
      gap={gap}
      bleed={bleed}
      still={still}
      onSettled={(isOpen) => settled(key, isOpen)}
    >
      {item}
    </Fold>
  ));
}
