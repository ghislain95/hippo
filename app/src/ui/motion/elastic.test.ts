// How far the parts of a list go when it is stretched (living-library design D2). On the shelves, with the
// real engine: `features/library/shelves/elastic.test.tsx`.
import { slackOf } from './elastic';

const PLACES = Array.from({ length: 29 }, (_, step) => -0.2 + step * 0.05);

describe('The shelves are stretched by a fast scroll', () => {
  test.each([1, 0.4, -0.4, -1])(
    'pulled by %d, a part is never less far down than the one above it',
    (pull) => {
      const ways = PLACES.map((place) => slackOf(pull, place));
      ways.slice(1).forEach((way, index) => expect(way).toBeGreaterThanOrEqual(ways[index]!));
      expect(Math.max(...ways.map(Math.abs))).toBeCloseTo(34 * Math.abs(pull));
    },
  );

  test('thrown down, the bottom goes down; thrown up, the top goes up', () => {
    expect([0, 0.5, 1].map((place) => slackOf(1, place) + 0)).toEqual([0, 17, 34]);
    expect([0, 0.5, 1].map((place) => slackOf(-1, place) + 0)).toEqual([-34, -17, 0]);
  });

  test('nothing pulls, nothing moves', () => {
    PLACES.forEach((place) => expect(slackOf(0, place) + 0).toBe(0));
  });
});
