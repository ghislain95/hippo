type Geometry = {
  /** Tops in the window, in points: of the scroll view, and of its content. */
  scrollTop: number;
  contentTop: number;
  /** The translucent header over the top of the scroll view. */
  headerHeight: number;
  keyboardTop: number;
  field: { top: number; bottom: number };
  /** The room left between the field and what is beside it. */
  gap: number;
};

/**
 * The offset that shows the field being typed in between the header and the keyboard, moving the
 * content as little as possible; null when nothing has to move. A field taller than that room
 * shows its top.
 */
export function revealOffset(geometry: Geometry): number | null {
  const { scrollTop, contentTop, headerHeight, keyboardTop, field, gap } = geometry;
  const hidden = field.bottom + gap - keyboardTop;
  const untilHeader = field.top - gap - (scrollTop + headerHeight);
  const move = Math.min(hidden, untilHeader);
  return move > 0 ? scrollTop - contentTop + move : null;
}
