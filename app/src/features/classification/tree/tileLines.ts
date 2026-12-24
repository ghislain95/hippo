import type { ShownCategory } from './shownRows';

/** What a root unfolds under its line: itself, for « Tout <nom> », then the rows under it. */
export type TilePanel = { root: ShownCategory; rows: ShownCategory[] };

/** The tiles that stand side by side, then what those unfolded show under them, in their order. */
export type TileLine = { tiles: ShownCategory[]; panels: TilePanel[] };

/**
 * The rows of a tree that unfolds in place (`shownRows`), cut in lines of `columns` roots
 * (library-tiles design D2). What a root unfolds comes under its line: nothing above it moves. Pure.
 */
export function tileLines(rows: readonly ShownCategory[], columns: number): TileLine[] {
  const roots: TilePanel[] = [];
  for (const row of rows) {
    if (row.depth === 0) {
      roots.push({ root: row, rows: [] });
    } else {
      roots.at(-1)?.rows.push(row);
    }
  }
  const lines: TileLine[] = [];
  for (let start = 0; start < roots.length; start += columns) {
    const line = roots.slice(start, start + columns);
    lines.push({
      tiles: line.map(({ root }) => root),
      panels: line.filter(({ root }) => root.unfolded),
    });
  }
  return lines;
}
