/**
 * @jest-environment node
 */
// The ink thread of Aujourd'hui is one image across a room, and the mascot swims along it by a function
// (living-today design D6, D8): that they are the same curve is checked on the image itself.
const { bodies, STRIPS } = require('../src/ui/art/mascotCut');
const { SWIMMER } = require('../src/ui/art/ThreadMascot');
const { crossing } = require('../src/ui/motion/line');
const { leanOf, stripsOf } = require('../src/ui/motion/sway');
const { swimAt, THREAD } = require('../src/ui/motion/thread');

const readPng = require('./readPng');

/** What an eye cannot tell: half the width of the stroke, in points. */
const CLOSE = 1.5;

/** The middle of the stroke in a column of the image, or in a row, in points; null without ink. */
function strokeIn(pixels) {
  let [sum, weight] = [0, 0];
  pixels.forEach((alpha, index) => {
    sum += alpha * (index + 0.5);
    weight += alpha;
  });
  return weight === 0 ? null : sum / weight;
}

const image = readPng('art/ink-thread.png');
const unit = image.height / THREAD.height;
const alpha = (x, y) => image.pixel(x, y)[3] / 255;

test('the thread is the curve that the mascot follows', () => {
  expect(image.width / unit).toBeCloseTo(THREAD.width, 0);

  // Along the page, where it is the flattest: the height of the stroke in each column.
  const [from, to] = [THREAD.from, THREAD.to].map((share) => share * image.width);
  const span = to - from;
  let furthest = 0;
  for (let step = 1; step < 100; step += 1) {
    const share = step / 100;
    const x = Math.floor(from + span * crossing(share));
    const column = Array.from({ length: image.height }, (_, y) => alpha(x, y));
    const middle = strokeIn(column);
    // Off the line, not off its height: near its ends it goes straight down.
    const slope = (6 * share * (1 - share) * span) / image.height;
    const off = Math.abs(middle - share * image.height) * (slope / Math.hypot(1, slope));
    furthest = Math.max(furthest, off / unit);
  }
  expect(furthest).toBeLessThan(CLOSE);
});

test('it comes from right under a block, and goes right behind the next one', () => {
  for (const [y, share] of [
    [0, THREAD.from],
    [image.height - 1, THREAD.to],
  ]) {
    const row = Array.from({ length: image.width }, (_, x) => alpha(x, y));
    expect(strokeIn(row) / image.width).toBeCloseTo(share, 1);
    expect(row.reduce((sum, ink) => sum + ink, 0) / unit).toBeGreaterThan(THREAD.stroke - 1);
  }
});

/** The steps of a transform as numbers, their units aside. */
const stepsOf = (transform) =>
  Object.assign(
    {},
    ...transform.map((step) =>
      Object.fromEntries(Object.entries(step).map(([name, value]) => [name, parseFloat(value)])),
    ),
  );
const radians = (degrees) => (degrees * Math.PI) / 180;

/** Each inked point of the diving mascot, one in six, from its middle, and the strip it moves with. */
function inkOf(name) {
  const { size, ...body } = bodies.diving;
  const five = stripsOf({ ...body, amplitude: SWIMMER.bend }, size, STRIPS / 2).strips;
  const { head, strips } = stripsOf(body, size, STRIPS);
  return [head, ...strips.map(({ box }) => box)].flatMap((box, place) => {
    const { width, height, pixel } = readPng(
      `art/mascot-${name}-${place === 0 ? 'head' : place}.png`,
    );
    const strip = place === 0 ? null : five[Math.floor((place - 1) / 2)];
    const points = [];
    for (let y = 0; y < height; y += 6) {
      for (let x = 0; x < width; x += 6) {
        if (pixel(x, y)[3] > 25) {
          points.push({ x: box.left + x / 3, y: box.top + y / 3, strip });
        }
      }
    }
    return points;
  });
}

test.each(['diving', 'diving-night'])(
  'behind a block, nothing of the mascot (%s) is in the room',
  (name) => {
    const { size } = bodies.diving;
    const scale = SWIMMER.long / size.width;
    const ink = inkOf(name);
    expect(ink.length).toBeGreaterThan(1_000);

    /** How far down the room each inked point is, the mascot `down` points under its top. */
    const placesAt = (down) => {
      const { translateY, rotate } = stepsOf(swimAt(down, 402));
      const phase = Math.PI + (2 * Math.PI * down) / SWIMMER.beat;
      return ink.map(({ x, y, strip }) => {
        let bent = y;
        if (strip !== null) {
          const { translateY: aside, skewY } = stepsOf(leanOf(strip, phase));
          bent += aside + (x - strip.box.left - strip.box.width / 2) * Math.tan(radians(skewY));
        }
        const [across, along] = [(x - size.width / 2) * scale, (bent - size.height / 2) * scale];
        return translateY + across * Math.sin(radians(rotate)) + along * Math.cos(radians(rotate));
      });
    };

    expect(Math.max(...placesAt(-SWIMMER.reach))).toBeLessThanOrEqual(0);
    expect(Math.min(...placesAt(THREAD.height + SWIMMER.reach))).toBeGreaterThanOrEqual(
      THREAD.height,
    );
    // In the middle of the room, it is whole.
    const middle = placesAt(THREAD.height / 2);
    expect(Math.min(...middle)).toBeGreaterThan(0);
    expect(Math.max(...middle)).toBeLessThan(THREAD.height);
  },
);
