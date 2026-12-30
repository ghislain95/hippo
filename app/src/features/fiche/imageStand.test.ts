import {
  atRest,
  closesAt,
  doubleOf,
  drawnIn,
  heldIn,
  laidOutAt,
  mostOf,
  movedBy,
  onTheWay,
  pulledTo,
  standOver,
  VIEWER,
  WHOLE,
  zoomedAbout,
} from './imageStand';

const window = { width: 400, height: 800 };

test('an image holds whole in the window, by its width or by its height', () => {
  expect(heldIn(2, window)).toEqual({ width: 400, height: 200 });
  expect(heldIn(0.25, window)).toEqual({ width: 200, height: 800 });
});

test('it starts over its place on the page, and arrives whole', () => {
  const from = standOver({ x: 20, y: 100, width: 200, height: 100 }, heldIn(2, window), window);
  expect(from).toEqual({ x: -80, y: -250, scale: 0.5 });
  expect(onTheWay(from, WHOLE, 0)).toEqual(from);
  expect(onTheWay(from, WHOLE, 1)).toEqual(WHOLE);
});

test('a long screenshot may be made wide enough to be read', () => {
  const held = heldIn(0.05, window);
  expect(held.width * doubleOf(held, window)).toBe(window.width);
  expect(mostOf(held, window)).toBeGreaterThan(doubleOf(held, window));
  expect(doubleOf(heldIn(1, window), window)).toBe(VIEWER.double);
});

test('what is under the fingers stays under them', () => {
  const finger = { x: 100, y: -50 };
  const { x, y, scale } = zoomedAbout(WHOLE, finger, 2);
  // The same point of the image, before and after.
  expect([(finger.x - x) / scale, (finger.y - y) / scale]).toEqual([100, -50]);
});

test('it comes to rest with no edge inside the window', () => {
  const held = heldIn(1, window);
  const rest = (x: number, y: number, scale: number) => atRest({ x, y, scale }, 4, held, window);
  expect(rest(500, 500, 3)).toEqual({ x: 400, y: 200, scale: 3 });
  expect(rest(30, 40, 0.8)).toMatchObject({ scale: 1 });
  expect(Math.abs(rest(30, 40, 0.8).x)).toBe(0);
  expect(rest(0, 0, 9).scale).toBe(4);
});

test('it resists past its edge, not on the way back', () => {
  expect(movedBy(100, 10, 100)).toBeCloseTo(103.5);
  expect(movedBy(100, -10, 100)).toBe(90);
  expect(movedBy(0, 10, 100)).toBe(10);
});

test('let go far enough or fast enough downwards, it closes', () => {
  expect(closesAt(VIEWER.far + 1, 0)).toBe(true);
  expect(closesAt(60, 0)).toBe(false);
  expect(closesAt(60, VIEWER.speed + 1)).toBe(true);
  // Thrown back up, or a tap that slips.
  expect(closesAt(200, -VIEWER.speed - 1)).toBe(false);
  expect(closesAt(5, 2_000)).toBe(false);
});

test('its ground clears as it is pulled down, never upwards', () => {
  expect(pulledTo(0, window)).toEqual({ ground: 1, scale: 1 });
  expect(pulledTo(-100, window)).toEqual({ ground: 1, scale: 1 });
  expect(pulledTo(200, window).ground).toBe(0.5);
  expect(pulledTo(900, window).ground).toBe(0);
});

test('it is laid out as large as it may be made, within what the memory holds', () => {
  const pixels = (ratio: number) => {
    const held = heldIn(ratio, window);
    const times = laidOutAt(held, window, 3);
    return { times, all: held.width * held.height * times * times * 9 };
  };
  // A long screenshot, 1179 by 6000: all its width, once zoomed.
  const long = heldIn(1179 / 6000, window);
  expect(long.width * laidOutAt(long, window, 3) * 3).toBeGreaterThanOrEqual(1179);
  for (const ratio of [0.05, 0.2, 0.75, 1, 4]) {
    expect(pixels(ratio).times).toBeGreaterThanOrEqual(1);
    expect(pixels(ratio).all).toBeLessThanOrEqual(16_000_001);
  }
});

test('in a place of another ratio, only what it draws is where it comes from', () => {
  const place = { x: 10, y: 100, width: 400, height: 300 };
  expect(drawnIn(place, 0.5)).toEqual({ x: 135, y: 100, width: 150, height: 300 });
  expect(drawnIn(place, 4 / 3)).toEqual(place);
});
