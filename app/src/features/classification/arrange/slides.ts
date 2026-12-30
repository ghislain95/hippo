// Where the rows of « Organiser » come from once a category was let go (fluid-changes). Pure.

type Moved = {
  /** The rows shown before, then after, by their category. */
  before: readonly number[];
  after: readonly number[];
  heightOf: (id: number) => number;
  /** The category let go, and where its copy was, from the top of the rows; null for one not dragged. */
  id: number;
  heldAt: number | null;
  /** No way is longer: the height of the window. */
  most: number;
};

function topsOf(ids: readonly number[], heightOf: (id: number) => number): Map<number, number> {
  let top = 0;
  return new Map(
    ids.map((id) => {
      const at: [number, number] = [id, top];
      top += heightOf(id);
      return at;
    }),
  );
}

/**
 * How far from its place each row was, in points under it: the category from where its copy was let go, the
 * others from where they were. None for a row that keeps its place, nor for one that was not shown.
 */
export function slidesAfter({
  before,
  after,
  heightOf,
  id,
  heldAt,
  most,
}: Moved): ReadonlyMap<number, number> {
  const [from, to] = [topsOf(before, heightOf), topsOf(after, heightOf)];
  if (heldAt !== null) {
    from.set(id, heldAt);
  }
  return new Map(
    [...to].flatMap(([row, top]): [number, number][] => {
      const way = (from.get(row) ?? top) - top;
      return Math.abs(way) < 1 ? [] : [[row, Math.max(-most, Math.min(most, way))]];
    }),
  );
}
