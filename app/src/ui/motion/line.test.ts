// A line that goes down a page, from knot to knot (dive design D7), pure.
import { crossing, turnedAt, xAt, type Knot } from './line';

/** Straight, across to the left, back to the right, straight. */
const LINE: Knot[] = [
  { y: 0, x: 300 },
  { y: 100, x: 300 },
  { y: 300, x: 60 },
  { y: 500, x: 300 },
  { y: 700, x: 300 },
];

describe('A line goes from knot to knot', () => {
  test('softly at both ends, and by its middle', () => {
    expect([0, 0.5, 1].map(crossing)).toEqual([0, 0.5, 1]);
    // No corner where it meets a straight part.
    expect(crossing(0.01)).toBeLessThan(0.001);
    expect(crossing(0.99)).toBeGreaterThan(0.999);
  });

  test('its knots are on it, and it is straight between two of the same side', () => {
    for (const { y, x } of LINE) {
      expect(xAt(LINE, y)).toBeCloseTo(x, 10);
    }
    expect(xAt(LINE, 50)).toBe(300);
    expect(xAt(LINE, 200)).toBeCloseTo(180, 10);
    expect(xAt(LINE, 400)).toBeCloseTo(180, 10);
  });

  test('beyond its ends, it goes on straight', () => {
    expect(xAt(LINE, -50)).toBe(300);
    expect(xAt(LINE, 900)).toBe(300);
  });

  test('one is turned to where it goes next', () => {
    const turned = [-10, 50, 200, 299, 301, 499, 600, 900].map((y) => turnedAt(LINE, y));
    // Down the first straight part, already to the left; past the last crossing, as it was.
    expect(turned).toEqual([-1, -1, -1, -1, 1, 1, 1, 1]);
  });

  test('a line that never crosses is looked at from its side', () => {
    expect(
      turnedAt(
        [
          { y: 0, x: 300 },
          { y: 100, x: 300 },
        ],
        50,
      ),
    ).toBe(-1);
    expect(xAt([], 50)).toBe(0);
  });
});
