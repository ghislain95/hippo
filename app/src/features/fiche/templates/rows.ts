import { createContext, useContext, useMemo } from 'react';

import { plainRows, type PassageRow, type PassageRows } from '../editing/passageRows';

/** The lines of the fiche drawn, by field; null where a template is drawn without them. */
export const RowsContext = createContext<PassageRows | null>(null);

const NONE: readonly PassageRow[] = [];

/** The lines of the field `at`, those removed included; none of a field that has no passage. */
export function useRowsAt(): (at: string) => readonly PassageRow[] {
  const rows = useContext(RowsContext);
  return (at) => rows?.get(at) ?? NONE;
}

/**
 * The lines a list draws: those of its field `at` in the fiche, else its items as they are, that nothing is
 * done with.
 */
export function useRows(at: string | undefined, items: readonly string[]): readonly PassageRow[] {
  const rows = useContext(RowsContext);
  const known = at === undefined ? undefined : rows?.get(at);
  return useMemo(() => known ?? plainRows(items), [known, items]);
}
