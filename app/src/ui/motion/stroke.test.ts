import { STROKE, strokeDrawnOf, strokeTipOf } from './stroke';

/** What shows of a page, in points. */
const VISIBLE = 675;

/** How much of a stroke is drawn when its title is this far down what shows, 0 at its top, 1 at its bottom. */
const drawnAt = (down: number, { distance = 1_000, end = 5_000 } = {}) => {
  const top = distance + down * VISIBLE;
  return strokeDrawnOf(strokeTipOf(distance, VISIBLE, end), top - VISIBLE, VISIBLE);
};

describe('A stroke of ink underlines the title of a block', () => {
  test('it is drawn from the bottom of what is seen to three quarters of it', () => {
    expect(drawnAt(1)).toBe(0);
    expect(drawnAt(0.97)).toBeCloseTo(0, 10);
    expect(drawnAt(0.85)).toBeCloseTo(0.5, 10);
    expect(drawnAt(0.73)).toBeCloseTo(1, 10);
    // Held at both ends: what is written once is not written again.
    expect([drawnAt(1.2), drawnAt(0.99), drawnAt(0.7), drawnAt(-3)]).toEqual([0, 0, 1, 1]);
  });

  test('Every stroke is whole at the end of the page', () => {
    // A last block whose title never leaves the bottom of the screen, then a page that does not scroll.
    for (const end of [5_000, 120, 0]) {
      for (const down of [1, 0.98, 0.9, 0.2]) {
        expect(drawnAt(down, { distance: end, end })).toBeCloseTo(1, 10);
      }
      // Pulled past its end, as iOS lets a finger do.
      expect(drawnAt(1, { distance: end + 80, end })).toBeCloseTo(1, 10);
    }

    // It gets there with the last points of the page, never back, and never in one image.
    const [end, top] = [5_000, 5_000 + 0.98 * VISIBLE];
    const way = Array.from({ length: 401 }, (_, step) => end - 400 + step).map((distance) =>
      strokeDrawnOf(strokeTipOf(distance, VISIBLE, end), top - VISIBLE, VISIBLE),
    );
    expect(way[0]).toBe(0);
    expect(way.at(-1)).toBeCloseTo(1, 10);
    way.slice(1).forEach((drawn, index) => {
      expect(drawn).toBeGreaterThanOrEqual(way[index]!);
      expect(drawn - way[index]!).toBeLessThan(0.02);
    });
  });

  test('it is not started as long as its page is not measured, or its place not known', () => {
    expect(strokeDrawnOf(strokeTipOf(100, VISIBLE, Number.NaN), -500, VISIBLE)).toBe(0);
    expect(strokeDrawnOf(strokeTipOf(100, Number.NaN, 5_000), -500, Number.NaN)).toBe(0);
    expect(strokeDrawnOf(strokeTipOf(100, VISIBLE, 5_000), Number.NaN, VISIBLE)).toBe(0);
  });

  test('it is a mark, not a line: shorter than a title, a few points under it', () => {
    expect(STROKE).toEqual({ width: 74, height: 9, under: 4 });
  });
});
