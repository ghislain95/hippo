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

/** A position as far as the pages on screen depend on it: halfway wherever it is between two. */
export function placeOf(position: number): number {
  return Number.isInteger(position) ? position : Math.floor(position) + 0.5;
}
