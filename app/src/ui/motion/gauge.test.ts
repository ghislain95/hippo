import { filledAt, placeAt, shareOf } from './gauge';

test('a gauge takes the place closest to its ink, never less than the first', () => {
  expect([1, 2, 3].map((place) => placeAt(shareOf(place, 3), 3))).toEqual([1, 2, 3]);
  expect([0, 0.49, 0.51, 0.82, 0.84, 1].map((share) => placeAt(share, 3))).toEqual([
    1, 1, 2, 2, 3, 3,
  ]);
});

test('its ink follows the finger from where it was, inside the gauge', () => {
  expect(filledAt(2 / 3, 30, 300, 3)).toBeCloseTo(2 / 3 + 0.1, 10);
  expect(filledAt(2 / 3, 500, 300, 3)).toBe(1);
  expect(filledAt(2 / 3, -500, 300, 3)).toBeCloseTo(1 / 3, 10);
  // Not laid out yet, it does not move.
  expect(filledAt(2 / 3, 40, 0, 3)).toBeCloseTo(2 / 3, 10);
});
