import { cloudSize } from './cloudSize';

describe('cloudSize', () => {
  test.each([
    // [count, max, size]
    [6, 6, 'large'],
    [4, 6, 'large'], // exactly two thirds
    [3, 6, 'medium'],
    [2, 6, 'medium'], // exactly one third
    [1, 6, 'small'],
    [7, 9, 'large'],
    [5, 9, 'medium'], // below two thirds (15 < 18)
    [3, 9, 'medium'],
    [2, 9, 'small'], // below one third (6 < 9)
    [1, 1, 'large'], // a single tag
  ] as const)('%i of %i is %s', (count, max, size) => {
    expect(cloudSize(count, max)).toBe(size);
  });

  test('every tag of the same count is large', () => {
    expect([3, 3, 3].map((count) => cloudSize(count, 3))).toEqual(['large', 'large', 'large']);
  });
});
