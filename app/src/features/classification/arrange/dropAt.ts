// Where a row dragged over the others would go (category-order design D9). Pure.
import type { Place } from './draft';

/** A row as drawn, in the coordinates of the content of the list. */
export type RowBox = {
  id: number;
  parentId: number | null;
  depth: number;
  unfolded: boolean;
  y: number;
  height: number;
};

/** What shows the place, in the coordinates of the content of the list. */
export type Mark =
  { kind: 'line'; y: number; depth: number } | { kind: 'frame'; y: number; height: number };

export type Aim = { place: Place; mark: Mark };

/** The part of a row, at its top and at its bottom, that means « between ». */
const EDGE = 0.28;

/** Two boxes that touch differ by less than this: positions are rounded to the pixel. */
const ROUNDING = 1;

export function dropAt(
  y: number,
  boxes: readonly RowBox[],
  dragged: ReadonlySet<number>,
): Place | null {
  return aimAt(y, boxes, dragged)?.place ?? null;
}

/** The place under the finger and its mark, which depends on the row and not on the place alone. */
export function aimAt(
  y: number,
  boxes: readonly RowBox[],
  dragged: ReadonlySet<number>,
): Aim | null {
  const last = boxes.at(-1);
  if (last === undefined) {
    return null;
  }
  const end = last.y + last.height;
  if (y >= end) {
    return {
      place: { kind: 'between', parentId: null, before: null },
      mark: { kind: 'line', y: end, depth: 0 },
    };
  }
  // Above every row, the first one answers: before it.
  const index = boxes.findIndex((box) => y < box.y + box.height);
  const box = boxes[index];
  if (box === undefined || dragged.has(box.id)) {
    return null;
  }
  const part = (y - box.y) / box.height;
  if (part < EDGE) {
    return {
      place: { kind: 'between', parentId: box.parentId, before: box.id },
      mark: { kind: 'line', y: box.y, depth: box.depth },
    };
  }
  if (part <= 1 - EDGE) {
    return {
      place: { kind: 'onto', parentId: box.id },
      mark: { kind: 'frame', y: box.y, height: box.height },
    };
  }
  const parentId = box.unfolded ? box.id : box.parentId;
  const next = boxes
    .slice(index + 1)
    .find((other) => other.parentId === parentId && !dragged.has(other.id));
  return {
    place: { kind: 'between', parentId, before: next?.id ?? null },
    mark: { kind: 'line', y: box.y + box.height, depth: box.depth + (box.unfolded ? 1 : 0) },
  };
}

/**
 * How far above the finger the copy of the row ends, so that it never hides the name it is dropped
 * on: the height of the row under the finger, or what it already was. It only grows during a drag:
 * following each row, the copy would jump while the list scrolls.
 */
export function liftOver(y: number, boxes: readonly RowBox[], lift: number): number {
  const under = boxes.find((box) => y >= box.y && y < box.y + box.height);
  return Math.max(lift, under?.height ?? 0);
}

export function sameAim(a: Aim | null, b: Aim | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return samePlace(a.place, b.place) && a.mark.y === b.mark.y;
}

export function samePlace(a: Place, b: Place): boolean {
  return (
    a.kind === b.kind &&
    a.parentId === b.parentId &&
    (a.kind === 'between' ? a.before : null) === (b.kind === 'between' ? b.before : null)
  );
}

/**
 * The boxes of the rows drawn, or null while the rows have not all said where they now are. Rows
 * touch each other: a gap or an overlap means that some still give their place of before.
 */
export function boxesOf(
  rows: readonly Omit<RowBox, 'y' | 'height'>[],
  layouts: ReadonlyMap<number, { y: number; height: number }>,
  top: number,
): RowBox[] | null {
  const boxes: RowBox[] = [];
  let expected = 0;
  for (const row of rows) {
    const layout = layouts.get(row.id);
    if (layout === undefined || Math.abs(layout.y - expected) > ROUNDING) {
      return null;
    }
    boxes.push({ ...row, y: top + layout.y, height: layout.height });
    expected = layout.y + layout.height;
  }
  return boxes;
}
