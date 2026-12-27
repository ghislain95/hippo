// Where the cards behind are in a pile that fans out (today-pile design D5). What is drawn:
// `CardDeck.test.tsx`.
import { behindAt, FAN, fanAt, FAN_ROOM, fanOpenOf } from './pile';

const WINDOW = 800;

test('a pile opens as its top goes from the bottom of the window to its middle', () => {
  const open = (into: number) => fanOpenOf(into, WINDOW);

  expect([open(Number.NaN), open(-50), open(0), open(FAN.from * WINDOW)]).toEqual([0, 0, 0, 0]);
  expect(open((FAN.from + FAN.over / 2) * WINDOW)).toBeCloseTo(0.5);
  expect([open((FAN.from + FAN.over) * WINDOW), open(5_000)]).toEqual([1, 1]);
});

test('from one place to the next, a card goes without a jump', () => {
  for (let depth = 0; depth < 3; depth += 0.05) {
    const [here, there] = [fanAt(depth, 1), fanAt(depth + 0.05, 1)];
    expect(Math.abs(there.up - here.up)).toBeLessThan(1);
    expect(Math.abs(there.turn - here.turn)).toBeLessThan(0.4);
  }
  expect(fanAt(3, 1)).toEqual(fanAt(2, 1));
});

test('the last card, its corner turned up, goes over the room of the pile by less than a gap', () => {
  // The widest card of an iPhone, 0.9 of it, round corners left out.
  const corner = (408 / 2) * 0.9 * Math.sin((FAN.turns[1] * Math.PI) / 180);

  expect(fanAt(2, 1).up + corner - FAN_ROOM).toBeLessThan(8);
});

test('a pile that does not fan out shows its lower edges', () => {
  expect(behindAt(1, 500, null).lower).toBeCloseTo(33);
  expect(behindAt(1, 500, null).turn).toBe(0);
  expect(behindAt(1, 500, 1)).toEqual({ lower: -FAN.rise, turn: FAN.turns[0] });
  expect(behindAt(1, 500, 0).lower).toBeCloseTo(0);
});
