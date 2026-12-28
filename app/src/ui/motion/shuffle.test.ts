// Where each card is while the pile steps aside (review-later design D5).
import { lowerAt, scaleAt } from './pile';
import {
  HALF,
  lastDepthOf,
  openAt,
  outAt,
  paceOf,
  shuffleAt,
  timeOf,
  type Seat,
  type ShuffleWay,
} from './shuffle';

const DECK = { width: 340, height: 500 };
const HEIGHT = 480;
const at = (seat: Seat, t: number, floor = 0) => shuffleAt(seat, t, floor, DECK, HEIGHT, 0);
const seats = (of: number, way: ShuffleWay = 'under') =>
  Array.from({ length: of }, (_, index): Seat => ({ at: index, of, way }));
/** A card of the resting pile, this deep. */
const resting = (depth: number) => ({
  x: 0,
  y: lowerAt(depth, HEIGHT),
  scale: scaleAt(depth),
  turn: 0,
  opacity: depth > 2 ? 0 : 1,
});
const close = (pose: object) =>
  Object.fromEntries(
    Object.entries(pose).map(([name, value]) => [name, expect.closeTo(value as number, 6)]),
  );

describe.each([2, 3, 4])('a pile of %d', (of) => {
  test('starts as the resting pile, the card put off in front', () => {
    seats(of).forEach((seat) => expect(at(seat, 0)).toEqual(close(resting(seat.at))));
  });

  test('ends as the resting pile, the card put off the last one', () => {
    seats(of).forEach((seat) => {
      const depth = seat.at === 0 ? of - 1 : seat.at - 1;
      expect(at(seat, 1)).toEqual(close(resting(depth)));
      expect(lastDepthOf(seat)).toBe(depth);
    });
  });

  test('comes back the same way, to where it was', () => {
    seats(of, 'over').forEach((seat) => {
      expect(lastDepthOf(seat)).toBe(seat.at);
      const [there, back] = [timeOf('under', 0.3), timeOf('over', 0.7)];
      expect(back).toBeCloseTo(there);
      expect(at(seat, back)).toEqual(close(at({ ...seat, way: 'under' }, there)));
    });
  });

  test('nothing jumps on the way', () => {
    seats(of).forEach((seat) => {
      for (let t = 0; t < 1; t += 0.002) {
        const [now, next] = [at(seat, t), at(seat, t + 0.002)];
        expect(Math.abs(next.x - now.x)).toBeLessThan(8);
        expect(Math.abs(next.y - now.y)).toBeLessThan(8);
        expect(Math.abs(next.scale - now.scale)).toBeLessThan(0.02);
      }
    });
  });
});

test('half-way, the card is out on the left, the others on the right, smaller', () => {
  const [card, ...others] = seats(4).map((seat) => at(seat, HALF));

  expect(card).toEqual({
    x: expect.closeTo(-0.41 * 340, 0),
    y: expect.closeTo(0.12 * 500, 0),
    scale: expect.closeTo(0.64, 2),
    turn: expect.closeTo(-7, 1),
    opacity: 1,
  });
  expect(others.map(({ x, scale }) => [Math.round(x), scale])).toEqual(
    others.map(() => [78, expect.closeTo(0.62, 5)]),
  );
  expect(others.map(({ turn }) => turn)).toEqual(
    [2.4, -1.8, 1.6].map((turn) => expect.closeTo(turn, 5)),
  );
  expect([outAt(0), outAt(HALF), outAt(1)]).toEqual([0, 1, 1]);
});

test('one that follows another starts with the pile already aside, and ends at rest', () => {
  for (const way of ['under', 'over'] as const) {
    const opens = [0, 0.1, 0.2, 0.5, 1].map((progress) => openAt(way, timeOf(way, progress), 0.8));
    expect(opens[0]).toBeCloseTo(0.8);
    expect(opens[1]).toBeGreaterThan(0.8);
    expect(opens[2]).toBeGreaterThan(opens[1]!);
    expect(opens.slice(3)).toEqual([1, 0]);
  }
  expect(at({ at: 1, of: 4, way: 'under' }, 0, 1).x).toBeCloseTo(0.23 * 340);
});

test('one that follows another within four seconds goes faster', () => {
  expect([paceOf(Infinity), paceOf(4_000), paceOf(3_999)]).toEqual([1, 1, 0.64]);
});
