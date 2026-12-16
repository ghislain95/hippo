// How fast the list scrolls by itself while a row is held near its top or its bottom
// (category-order design D9, D10). Pure.

/** How close to the visible top or bottom the finger makes the list scroll, in points. */
const ZONE = 70;
/** Points a second, where the zone begins and at the very edge. */
const SLOWEST = 300;
const FASTEST = 900;

/** The speed of the list, in points a second: negative towards its top, 0 out of both zones. */
export function edgeSpeed(y: number, visible: { top: number; bottom: number }): number {
  const above = ZONE - (y - visible.top);
  const below = ZONE - (visible.bottom - y);
  const into = Math.max(above, below);
  if (into <= 0) {
    return 0;
  }
  const speed = SLOWEST + (FASTEST - SLOWEST) * Math.min(into / ZONE, 1);
  return above > below ? -speed : speed;
}
