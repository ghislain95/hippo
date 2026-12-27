// A gauge filled to one of its places by a finger (news-screens design D4): where the ink is for a finger,
// and which place it is at. Pure; run on the UI thread, where the finger is followed.

/** The share of a gauge that is filled at a place, the first being 1. */
export function shareOf(place: number, places: number): number {
  'worklet';
  return place / places;
}

/** The place a gauge filled to `share` would take, let go now: the closest, the first at least. */
export function placeAt(share: number, places: number): number {
  'worklet';
  return Math.max(1, Math.min(places, Math.round(share * places)));
}

/** How much is filled for a finger that took the ink at `start` and moved by `dx` on this `width`. */
export function filledAt(start: number, dx: number, width: number, places: number): number {
  'worklet';
  const share = width === 0 ? start : start + dx / width;
  return Math.max(shareOf(1, places), Math.min(1, share));
}
