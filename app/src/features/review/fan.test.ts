import { COVER, FAN_HEIGHT, fanPlace } from './fan';

const places = (count: number) => Array.from({ length: count }, (_, i) => fanPlace(i, count));

test('a fan is open evenly around its middle, the latest item on the right', () => {
  expect(places(1)).toEqual([{ x: 0, y: 0, turn: 0 }]);
  const five = places(5);
  expect(five.map(({ x }) => x)).toEqual([80, 40, 0, -40, -80]);
  expect(five.map(({ turn }) => turn)).toEqual([14, 7, 0, -7, -14]);
  expect(five[0]!.y).toBe(five[4]!.y);
  expect(five[2]!.y).toBe(0);
});

test('five covers stay in the room of the fan, on the narrowest iPhone', () => {
  // The screen, less the margins of the page and of the card.
  const room = 375 - 4 * 16;
  for (const { x, y, turn } of places(5)) {
    const angle = (Math.abs(turn) * Math.PI) / 180;
    const [wide, high] = [
      COVER.width * Math.cos(angle) + COVER.height * Math.sin(angle),
      COVER.width * Math.sin(angle) + COVER.height * Math.cos(angle),
    ];
    expect(Math.abs(x) + wide / 2).toBeLessThanOrEqual(room / 2);
    // The middle one starts at the top of the room, once turned as the last ones are.
    expect(y + high / 2 + COVER.height / 2).toBeLessThanOrEqual(FAN_HEIGHT);
  }
});
