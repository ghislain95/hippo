import { shortcutColumns } from './shortcutColumns';

/** The standard text sizes of iOS: the default one, then each larger one. */
const SCALES = [1, 1.118, 1.235, 1.353];

test('The shortcuts stand two by two when a name has no room', () => {
  const columns = (width: number) => SCALES.map((scale) => shortcutColumns(width, scale));

  expect(columns(320)).toEqual([2, 2, 2, 2]);
  expect(columns(375)).toEqual([4, 4, 2, 2]);
  expect(columns(390)).toEqual([4, 4, 2, 2]);
  expect(columns(393)).toEqual([4, 4, 4, 2]);
  expect(columns(402)).toEqual([4, 4, 4, 2]);
  expect(columns(440)).toEqual([4, 4, 4, 4]);
  expect(shortcutColumns(375, 0.824)).toBe(4);
});
