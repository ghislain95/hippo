// Where the list of « Ranger » goes to show a category chosen in what its field finds (filing-sheet
// design D4). Pure.

export type Place = {
  /** The row, from the top of the content. */
  row: { top: number; height: number };
  /** The bar of the sheet, which iOS keeps over the top of the list. */
  barHeight: number;
  /** What is laid over the list under the bar; 0 when it scrolls with it. */
  headHeight: number;
  /** The whole list, what covers it included. */
  height: number;
  /** What covers its bottom, and the space kept above it. */
  covered: number;
  /** What iOS keeps under it included. */
  contentHeight: number;
};

/**
 * The offset that shows the row: the top of the list when it is seen from there, else the row a third of
 * the way down, with what is around it.
 */
export function offsetToShow({
  row,
  barHeight,
  headHeight,
  height,
  covered,
  contentHeight,
}: Place): number {
  // Under a translucent bar, iOS starts a list above its zero.
  const top = -barHeight;
  if (row.top + row.height - top <= height - covered) {
    return top;
  }
  const above = barHeight + headHeight;
  const third = row.top - above - (height - above - covered) / 3;
  return Math.max(top, Math.min(third, contentHeight - height));
}
