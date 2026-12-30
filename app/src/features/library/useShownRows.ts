import { useMemo } from 'react';

import { useFoldedRows, type FoldedRow } from '@/ui/motion/foldedRows';

import type { ListRow, ShownList } from './useList';

/** Under the last row, never drawn: a list that empties, or fills again, still has a row in common. */
const GROUND = null;

const keyOf = (row: ListRow | null) => row?.key ?? 'ground';

/**
 * The rows of a list to draw, each in a `Fold` (fluid-changes design D3): one filed elsewhere folds where it
 * was, one that « Annuler » gives back unfolds. Another list, another filter or search, and the next items
 * read take their place at once.
 */
export function useShownRows({ rows: read, asked }: Pick<ShownList, 'rows' | 'asked'>) {
  const items = useMemo(() => [...read, GROUND], [read]);
  const { rows, settled } = useFoldedRows<ListRow | null>(items, keyOf, { of: asked });
  const shown = useMemo(
    () => rows.filter((row): row is FoldedRow<ListRow> => row.item !== GROUND),
    [rows],
  );
  return { rows: shown, onSettled: settled };
}
