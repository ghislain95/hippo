// What a card let go does (review-deck design D8). A screen 390 points wide: its third is 130.
import { heldAt, outcomeOf, takenAt, tiltOf } from './cardPan';

const WIDTH = 390;

describe('A card let go goes, or comes back', () => {
  test.each([
    // Distance alone.
    ['past the third to the right', 131, 0, true, 'right'],
    ['past the third to the left', -131, 0, true, 'left'],
    ['on the third', 130, 0, true, 'right'],
    ['before the third', 129, 0, true, 'back'],
    ['a quarter to the right', 97.5, 0, true, 'back'],
    ['a quarter to the left', -97.5, 0, true, 'back'],
    ['at its place', 0, 0, true, 'back'],
    // Thrown.
    ['thrown to the right', 60, 900, true, 'right'],
    ['thrown to the left', -60, -900, true, 'left'],
    ['at the speed of a throw', 40, 600, true, 'right'],
    ['too slow for a throw', 60, 599, true, 'back'],
    ['too short for a throw', 39, 2_000, true, 'back'],
    ['thrown back to its place', 60, -900, true, 'back'],
    ['thrown back from past the third', 200, -900, true, 'back'],
    ['thrown back from past the left third', -200, 900, true, 'back'],
    // Called back: gentler than a throw.
    ['going back slowly past the third', 200, -199, true, 'right'],
    ['called back from past the third', 200, -200, true, 'back'],
    ['called back from past the left third', -200, 200, true, 'back'],
    // A card that does not go to the left.
    ['past the left third, on one side only', -300, 0, false, 'back'],
    ['thrown to the left, on one side only', -60, -900, false, 'back'],
    ['past the third, on one side only', 200, 0, false, 'right'],
  ] as const)('%s', (_, dx, speed, goesLeft, outcome) => {
    expect(outcomeOf(dx, dx, speed, WIDTH, goesLeft)).toBe(outcome);
  });

  test('a card caught far from its place comes back when the finger moved it that way', () => {
    // On its way back from the right, caught at 250 points, and moved 15 points to the left.
    expect(outcomeOf(235, -15, -50, WIDTH, true)).toBe('back');
    expect(outcomeOf(-235, 15, 50, WIDTH, true)).toBe('back');
    expect(outcomeOf(265, 15, 50, WIDTH, true)).toBe('right');
  });
});

describe('A card is where the finger is', () => {
  test.each([
    ['to the right, however far', 300, true, 300],
    ['to the left', -100, true, -100],
    ['on the left third', -130, true, -130],
    ['past the left third, it resists', -230, true, -165],
    ['not to the left', -100, false, 0],
    ['to the right alone', 300, false, 300],
  ] as const)('%s', (_, finger, goesLeft, place) => {
    expect(heldAt(finger, WIDTH, goesLeft)).toBeCloseTo(place);
  });

  test('taken again where it resists, it does not jump', () => {
    for (const place of [-165, -130, -20, 0, 200]) {
      expect(heldAt(takenAt(place, WIDTH), WIDTH, true)).toBeCloseTo(place);
    }
  });
});

test('a card turns with the distance, four degrees at most', () => {
  expect(tiltOf(0, WIDTH)).toBe(0);
  expect(tiltOf(WIDTH / 2, WIDTH)).toBe(2);
  expect(tiltOf(-WIDTH, WIDTH)).toBe(-4);
  expect(tiltOf(WIDTH * 2, WIDTH)).toBe(4);
});
