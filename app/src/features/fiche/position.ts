/** What the scroll view and the template's wrapper tell of the fiche shown (design D12). */
export type PositionInput = {
  /** The content's offset: `contentOffset.y`. */
  offsetY: number;
  /** What the native header covers at the top: the offset at rest is minus it. */
  insetTop: number;
  /** The visible height: the layout height without what the header and the tab bar cover. */
  viewport: number;
  /** The bottom of the template's wrapper in the content. */
  templateBottom: number;
};

/**
 * The reading position (RG-75, design D12): how far the top of the visible area went from the
 * top of the content towards the point where the end of the template shows, from 0 to 1; what
 * lies below the template never counts. A template whose end shows without scrolling is
 * `short`: its position stays 0 while shown, and it is read when left (RG-76).
 */
export type Position = { value: number; short: boolean };

export function positionOf({
  offsetY,
  insetTop,
  viewport,
  templateBottom,
}: PositionInput): Position {
  const span = templateBottom - viewport;
  if (span <= 0) {
    return { value: 0, short: true };
  }
  return { value: Math.min(Math.max((offsetY + insetTop) / span, 0), 1), short: false };
}
