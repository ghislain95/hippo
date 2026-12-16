// Where the list of « Organiser » is, as far as JavaScript knows (category-order design D9, D10).
// Held outside React: its events come at each frame, and no drawing depends on it.

/** How long the list has been still before one of its rows can be grabbed. */
const STILL_MS = 100;
/** UIKit rounds an offset to the pixel: a third of a point at most. */
const SAME = 0.5;
/** How many of our own scroll commands may still be unanswered. */
const KEPT = 120;

export function createListOffset() {
  let at: number | null = null;
  let movedAt = -Infinity;
  /** The last offsets asked for during a drag; null outside one. */
  let asked: number[] | null = null;

  return {
    /** Null before the first scroll event: the list is then at its top. */
    at: () => at,
    /**
     * Whether a touch can take a row. A list that moves is stopped by the touch, as anywhere in iOS:
     * taken by the drag, the touch would be followed by both.
     */
    isStill: (now: number) => now - movedAt >= STILL_MS,
    /** A drag starts, then ends. */
    hold: () => {
      asked = [];
    },
    letGo: () => {
      asked = null;
    },
    /** The list is sent there, and is counted there at once. */
    sendTo: (to: number) => {
      at = to;
      asked = [...(asked ?? []).slice(1 - KEPT), to];
    },
    /** A scroll event. During a drag, those of our own commands come late and say nothing new. */
    told: (y: number, now: number) => {
      if (asked === null) {
        movedAt = now;
        at = y;
      } else if (!asked.some((offset) => Math.abs(offset - y) < SAME)) {
        at = y;
      }
    },
  };
}
