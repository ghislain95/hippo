/** A point of a line that only goes down: straight to the next one, or across to the other side. */
export type Knot = { y: number; x: number };

/** How far across the line is, for a share `t` of the way down: no corner at either end. */
export function crossing(t: number): number {
  'worklet';
  return 3 * t ** 2 - 2 * t ** 3;
}

/** The place in `line` of the knot under `y`; its length, past the last one. */
function nextOf(line: readonly Knot[], y: number): number {
  'worklet';
  const next = line.findIndex((knot) => knot.y > y);
  return next === -1 ? line.length : next;
}

/** Where the line is at a height of the page; beyond its ends, straight on. */
export function xAt(line: readonly Knot[], y: number): number {
  'worklet';
  const next = nextOf(line, y);
  const [from, to] = [line[next - 1], line[next]];
  if (from === undefined || to === undefined) {
    return (from ?? to)?.x ?? 0;
  }
  return from.x + (to.x - from.x) * crossing((y - from.y) / (to.y - from.y));
}

/**
 * To which side goes what follows the line down, -1 for the left: that of the crossing it is on, or of
 * the next one; past the last one, it stays as it was.
 */
export function turnedAt(line: readonly Knot[], y: number): -1 | 1 {
  'worklet';
  const across = (index: number) => (line[index]?.x ?? 0) - (line[index - 1]?.x ?? 0);
  const next = nextOf(line, y);
  for (let index = Math.max(next, 1); index < line.length; index += 1) {
    if (across(index) !== 0) {
      return across(index) < 0 ? -1 : 1;
    }
  }
  for (let index = Math.min(next, line.length) - 1; index > 0; index -= 1) {
    if (across(index) !== 0) {
      return across(index) < 0 ? -1 : 1;
    }
  }
  return -1;
}
