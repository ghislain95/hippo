import {
  dotShareOf,
  STROKE,
  STROKE_BOX,
  STROKE_ROOM,
  strokeDrawnOf,
  strokeTipOf,
  waveShareOf,
} from './stroke';

/** What shows of a page, in points. */
const VISIBLE = 675;

/** How much of a stroke is drawn when its title is this far down what shows, 0 at its top, 1 at its bottom. */
const drawnAt = (down: number, { distance = 1_000, end = 5_000 } = {}) => {
  const top = distance + down * VISIBLE;
  return strokeDrawnOf(strokeTipOf(distance, VISIBLE, end), top - VISIBLE, VISIBLE);
};

describe('A stroke of ink underlines the title of a block', () => {
  test('it is drawn from a tenth above the bottom of what is seen to under a quarter from its top', () => {
    expect(drawnAt(1)).toBe(0);
    expect(drawnAt(0.9)).toBeCloseTo(0, 10);
    expect(drawnAt(0.56)).toBeCloseTo(0.5, 10);
    expect(drawnAt(0.22)).toBeCloseTo(1, 10);
    // Held at both ends: what is written once is not written again.
    expect([drawnAt(1.2), drawnAt(0.92), drawnAt(0.2), drawnAt(-3)]).toEqual([0, 0, 1, 1]);
  });

  test('The dot comes last', () => {
    const at = (down: number) => [waveShareOf(drawnAt(down)), dotShareOf(drawnAt(down))];
    const close = (wave: number, dot: number) => [
      expect.closeTo(wave, 10),
      expect.closeTo(dot, 10),
    ];

    expect(at(0.9)).toEqual(close(0, 0));
    expect(at(0.66)).toEqual(close(0.5, 0));
    // In the middle of what is seen: nearly whole, and nothing of the dot.
    expect(at(0.5)).toEqual(close(5 / 6, 0));
    expect(at(0.42)).toEqual(close(1, 1 / 6));
    expect(at(0.34)).toEqual(close(1, 0.5));
    expect(at(0.22)).toEqual(close(1, 1));
    // Held where it is whole or not started.
    expect([dotShareOf(drawnAt(0.47)), waveShareOf(drawnAt(0.41))]).toEqual([0, 1]);
    expect(at(0.2)).toEqual([1, 1]);
  });

  test('Every stroke is whole at the end of the page', () => {
    // A last block whose title never leaves the bottom of the screen, then a page that does not scroll.
    for (const end of [5_000, 120, 0]) {
      for (const down of [1, 0.98, 0.9, 0.2]) {
        const drawn = drawnAt(down, { distance: end, end });
        expect([waveShareOf(drawn), dotShareOf(drawn)]).toEqual([1, 1]);
      }
      // Pulled past its end, as iOS lets a finger do.
      expect(dotShareOf(drawnAt(1, { distance: end + 80, end }))).toBe(1);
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

  // The drawing itself may change: these hold for any.
  test('it is a mark, not a line: its dot after its wave, both whole in its room', () => {
    const { width, height, under, dot } = STROKE;
    expect(dot.x - dot.radius).toBeGreaterThan(width);
    expect(dot.y - dot.radius).toBeGreaterThanOrEqual(0);
    expect(STROKE_BOX.width).toBeGreaterThanOrEqual(dot.x + dot.radius);
    expect(STROKE_BOX.height).toBeGreaterThanOrEqual(Math.max(height, dot.y + dot.radius));
    expect(STROKE_BOX.width).toBeLessThan(120);
    expect(STROKE_ROOM).toBe(under + STROKE_BOX.height);
  });
});
