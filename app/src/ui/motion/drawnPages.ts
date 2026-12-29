import type { NativeScrollEvent } from 'react-native';

/**
 * Whether pages let go by a finger are where they stop (`onScrollEndDrag`): they have no momentum then,
 * whose end iOS would tell.
 */
export const staysWhereLetGo = ({ contentOffset, targetContentOffset }: NativeScrollEvent) =>
  targetContentOffset !== undefined && Math.abs(targetContentOffset.x - contentOffset.x) < 1;

/**
 * The page whose neighbours « Pas à pas » draws with it (fiche-step-by-step design D1). Three pages are
 * drawn at most, and those on screen are always among them: a button pressed again before the pager
 * stops asks for a page further than what it shows, so they are the ones it meets first on its way.
 * `position` is where the pager is, in pages: 1.5 between the second and the third.
 */
export function centreOf(page: number, position: number): number {
  return page >= position
    ? Math.min(page, Math.floor(position) + 1)
    : Math.max(page, Math.ceil(position) - 1);
}

/**
 * The pages whose stroke is drawn: those on screen that are the page shown, or whose stroke already was. A
 * page has its own once it comes into sight, and loses it only out of sight. The same list when nothing
 * changes.
 */
export function inkedOf(
  inked: readonly number[],
  page: number,
  position: number,
): readonly number[] {
  const seen = [...new Set([Math.floor(position), Math.ceil(position)])];
  const next = seen.filter((index) => index === page || inked.includes(index));
  return next.length === inked.length && next.every((index) => inked.includes(index))
    ? inked
    : next;
}

/** A position as far as the pages on screen depend on it: halfway wherever it is between two. */
export function placeOf(position: number): number {
  return Number.isInteger(position) ? position : Math.floor(position) + 0.5;
}
