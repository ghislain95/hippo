// The page of « Pas à pas » by what it is, not by its rank (fiche-passages design D9): the user, or the
// other iPhone, may add or remove one above it. Pure.
type Page = { key: string };

/** A page, and those that followed it when it was last there. */
export type StepPlace = { key: string; after: readonly string[] };

/** The place of the page at `rank`; null without such a page. */
export function placeAt(pages: readonly Page[], rank: number): StepPlace | null {
  const page = pages[rank];
  return page === undefined
    ? null
    : { key: page.key, after: pages.slice(rank + 1).map(({ key }) => key) };
}

/** Where a place is now. Its page gone, the first left of those that followed it, else the last one. */
export function rankOf({ key, after }: StepPlace, pages: readonly Page[]): number {
  const found = [key, ...after].find((each) => pages.some((page) => page.key === each));
  return found === undefined
    ? Math.max(pages.length - 1, 0)
    : pages.findIndex((page) => page.key === found);
}

/** The same place with what follows it now; the same object when nothing changed, or once it is gone. */
export function followed(place: StepPlace, pages: readonly Page[]): StepPlace {
  const now = placeAt(
    pages,
    pages.findIndex(({ key }) => key === place.key),
  );
  return now === null || isSamePlace(now, place) ? place : now;
}

export function isSamePlace(a: StepPlace, b: StepPlace): boolean {
  return (
    a.key === b.key &&
    a.after.length === b.after.length &&
    a.after.every((key, index) => key === b.after[index])
  );
}
