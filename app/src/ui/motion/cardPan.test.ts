// What a card let go does (review-deck design D8). A screen 390 points wide: its third is 130.
import { heldAt, HOLD, leanTowards, outcomeOf, takenAt, tiltOf } from './cardPan';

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

describe('A card leans towards the finger', () => {
  const card = { width: 360, height: 500 };
  const still = { x: 0, y: 0 };

  test.each([
    ['held in its middle', { x: 0, y: 0 }, { rotateX: 0, rotateY: 0 }],
    // What is under the finger goes down: the left side for a finger on the left, the top at the top.
    ['held at its top left corner', { x: -0.5, y: -0.5 }, { rotateX: 6.5, rotateY: -6.5 }],
    ['held at its bottom right corner', { x: 0.5, y: 0.5 }, { rotateX: -6.5, rotateY: 6.5 }],
  ])('%s', (_, from, { rotateX, rotateY }) => {
    const lean = leanTowards(from, still, card);
    expect(lean.rotateX).toBeCloseTo(rotateX);
    expect(lean.rotateY).toBeCloseTo(rotateY);
  });

  test('more as the finger goes on, 16 degrees across and 14 up or down at most', () => {
    const across = [0, 60, 120, 600].map(
      (x) => leanTowards({ x: 0.5, y: 0 }, { x, y: 0 }, card).rotateY,
    );
    expect(across).toEqual(across.toSorted((a, b) => a - b));
    expect(across[1]).toBeCloseTo(9.5);
    expect(across.at(-1)).toBe(16);
    const small = { width: 200, height: 200 };
    expect(leanTowards(still, { x: -900, y: 900 }, small)).toEqual({ rotateX: -14, rotateY: -16 });
  });

  test('A tall card leans less', () => {
    /** How much nearer its far edge comes, in points. */
    const nearer = (height: number, y: number) => {
      const { rotateX } = leanTowards({ x: 0, y: 0.5 }, { x: 0, y }, { width: 360, height });
      return (height / 2) * Math.sin((Math.abs(rotateX) * Math.PI) / 180);
    };
    for (const y of [0, 400]) {
      expect(nearer(1_600, y)).toBeLessThanOrEqual(HOLD.nearest + 0.01);
      expect(nearer(1_600, y)).toBeGreaterThan(nearer(500, 0));
    }
    expect(
      leanTowards({ x: 0, y: 0.5 }, still, { width: 360, height: 1_600 }).rotateX,
    ).toBeGreaterThan(-6.5);
  });
});
