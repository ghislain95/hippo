// The tip of the ink thread of Aujourd'hui, and how much of a crossing it has drawn (living-today design
// D7), pure.
import { drawnOf, THREAD, tipOf } from './thread';

/** What shows of the page of an iPhone between its bars, and how far that page can be scrolled. */
const [VISIBLE, END] = [675, 3_400];
const { height } = THREAD;

test('The tip stops with the finger and goes back with it', () => {
  // The middle of a room 1,500 points down the page, at three fifths of what shows of it.
  const rests = 1_500 + height / 2 - 0.6 * VISIBLE;
  const drawnAt = (distance: number) => drawnOf(tipOf(distance, VISIBLE, END), 1_500, height);

  expect(drawnAt(rests)).toBeCloseTo(0.5, 10);
  // Point by point with the page, at the same height of the screen, and back the same way.
  expect(drawnAt(rests + 9)).toBeCloseTo(0.5 + 9 / height, 10);
  expect(drawnAt(rests - 9)).toBeCloseTo(0.5 - 9 / height, 10);
  expect(drawnAt(rests - height)).toBe(0);
  expect(drawnAt(rests + height)).toBe(1);
});

test('The whole thread is there at the end of the page', () => {
  // Its last block ends the page, 40 points under its room; then pages that hold in the screen.
  for (const [end, content] of [
    [END, END + VISIBLE],
    [120, VISIBLE + 120],
    [0, VISIBLE],
    [0, 300],
  ] as const) {
    const last = content - 40 - height;
    expect(drawnOf(tipOf(end, VISIBLE, end), last, height)).toBe(1);
    // Pulled past its end, it stays whole.
    expect(drawnOf(tipOf(end + 60, VISIBLE, end), last, height)).toBe(1);
  }
});

test('it never goes back while the page goes on, nor jumps where the end comes near', () => {
  for (const end of [END, 299, 40]) {
    let before = tipOf(0, VISIBLE, end);
    for (let distance = 1; distance <= end; distance += 1) {
      const tip = tipOf(distance, VISIBLE, end);
      expect(tip).toBeGreaterThan(before);
      expect(tip - before).toBeLessThan(2);
      before = tip;
    }
    expect(before).toBe(end + VISIBLE);
  }
});

test('nothing is drawn before the page is laid out', () => {
  const unknown = Number.NaN;

  expect(drawnOf(tipOf(0, unknown, unknown), 480, height)).toBe(0);
  expect(drawnOf(tipOf(0, VISIBLE, END), unknown, height)).toBe(0);
});
