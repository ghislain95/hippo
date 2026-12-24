import { columnsFor } from './columnsFor';

/** The standard text sizes of iOS: the default one, then each larger one. */
const SCALES = [1, 1.118, 1.235, 1.353];

describe('The roots are tiles in their colour', () => {
  test('The number of columns follows the width and the text size', () => {
    const columns = (width: number) => SCALES.map((scale) => columnsFor(width, scale));

    expect(columns(320)).toEqual([1, 1, 1, 1]);
    for (const width of [375, 390, 393]) {
      expect([width, columns(width)]).toEqual([width, [2, 2, 1, 1]]);
    }
    for (const width of [402, 420]) {
      expect([width, columns(width)]).toEqual([width, [2, 2, 2, 1]]);
    }
    expect(columns(440)).toEqual([2, 2, 2, 2]);
  });

  test('a wider screen has two columns at most, a smaller text no more than the default one', () => {
    expect([466, 669, 1024].map((width) => columnsFor(width, 1))).toEqual([2, 2, 2]);
    expect(columnsFor(375, 0.824)).toBe(2);
  });
});
