// Where the category lands when a place is touched, and how far the list goes to show both
// (category-card design D3). Pure.

type Touch = {
  /** The row touched, in the window, before anything moved. */
  row: { y: number; height: number };
  /** The height of the row of the category, and whether it was above the one touched. */
  self: { height: number; wasAbove: boolean };
  /** What is seen of the list: from under the head to the keyboard, or the button. */
  top: number;
  bottom: number;
  gap: number;
};

/**
 * How far the list has to go for the row touched and the category under it to be seen, back when
 * negative; 0 when they are. The row touched goes up by the height of the category when that one was
 * above it. Without room for both, the row touched stays in sight.
 */
export function moveToShow({ row, self, top, bottom, gap }: Touch): number {
  const starts = row.y - (self.wasAbove ? self.height : 0);
  const spare = starts - gap - top;
  const hidden = starts + row.height + self.height + gap - bottom;
  return spare < 0 ? spare : Math.max(0, Math.min(hidden, spare));
}
