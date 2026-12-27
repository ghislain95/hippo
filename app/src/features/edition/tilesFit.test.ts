import { tilesFit } from './tilesFit';

/** The text sizes of iOS below the accessibility ones. */
const SCALES = [0.82, 0.88, 0.94, 1, 1.12, 1.24, 1.35];

test('three tiles are side by side at the size of text most have, on every iPhone', () => {
  const inLine = (width: number) => SCALES.map((scale) => tilesFit(3, width, scale));

  expect(inLine(375)).toEqual([true, true, true, true, true, false, false]);
  expect(inLine(402)).toEqual([true, true, true, true, true, true, false]);
  expect(inLine(440)).toEqual([true, true, true, true, true, true, true]);
});

test('fewer tiles have more room', () => {
  expect(tilesFit(2, 375, 1.35)).toBe(true);
  expect(tilesFit(1, 320, 1.35)).toBe(true);
});
