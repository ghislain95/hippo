/**
 * @jest-environment node
 */
// The stroke under the title of a block is one image, that the app cuts as it draws it (touch-and-depth
// design D5): its size is told twice, and an image cut short would only be seen on a screen.
const { MARGIN_STROKE, STROKE } = require('../src/ui/motion/stroke');

const readPng = require('./readPng');

/** Those of `ui/art/WaitWave`. */
const SIZES = { large: { width: 56, height: 20 }, small: { width: 26, height: 10 } };
const image = readPng('art/ink-stroke.png');
const alpha = (x, y) => image.pixel(x, y)[3] / 255;
const columns = Array.from({ length: image.width }, (_, x) =>
  Array.from({ length: image.height }, (__, y) => alpha(x, y)),
);
const rows = Array.from({ length: image.height }, (_, y) => columns.map((column) => column[y]));
const inkOf = (line) => line.reduce((sum, ink) => sum + ink, 0);

test('the stroke is as large as the app shows it, three pixels by point', () => {
  expect([image.width, image.height]).toEqual([3 * STROKE.width, 3 * STROKE.height]);
});

test('it goes from one end to the other without a gap, and nothing of it is cut', () => {
  const inked = columns.map((column) => inkOf(column) / 3);
  // As wide as its frame, to the round of its ends. Seen straight up, its three points are a little more
  // where the small waves go up and down.
  expect(inked.slice(6, -6).every((width) => width > 2.5 && width < 4.5)).toBe(true);
  expect([inked[0], inked.at(-1)].every((width) => width < 1)).toBe(true);
  // Above and below, the edges of the image are clear.
  expect([inkOf(rows[0]), inkOf(rows.at(-1))]).toEqual([0, 0]);
});

test.each(['large', 'small'])('the swell of a wait is whole, as large as shown: %s', (size) => {
  const { width, height } = SIZES[size];
  const swell = readPng(`art/wait-wave${size === 'small' ? '-small' : ''}.png`);
  const inkAt = (x, y) => swell.pixel(x, y)[3] / 255;
  expect([swell.width, swell.height]).toEqual([3 * width, 3 * height]);
  const across = Array.from({ length: swell.width }, (_, x) =>
    inkOf(Array.from({ length: swell.height }, (__, y) => inkAt(x, y))),
  );
  // Without a gap, up to the round of its ends.
  expect(across.slice(6, -6).every((ink) => ink > 5)).toBe(true);
  const edges = [0, swell.height - 1].map((y) =>
    inkOf(Array.from({ length: swell.width }, (_, x) => inkAt(x, y))),
  );
  expect(edges).toEqual([0, 0]);
});

test('the stroke of the margin goes from its top to its bottom, and nothing of it is cut', () => {
  const margin = readPng('art/margin-stroke.png');
  const inkAt = (x, y) => margin.pixel(x, y)[3] / 255;
  expect([margin.width, margin.height]).toEqual([
    3 * MARGIN_STROKE.width,
    3 * MARGIN_STROKE.height,
  ]);
  const across = Array.from({ length: margin.height }, (_, y) =>
    inkOf(Array.from({ length: margin.width }, (__, x) => inkAt(x, y))),
  );
  expect(across.slice(9, -9).every((ink) => ink / 3 > 2 && ink / 3 < 3.5)).toBe(true);
  const sides = Array.from({ length: margin.height }, (_, y) => [
    inkAt(0, y),
    inkAt(margin.width - 1, y),
  ]);
  expect(sides.flat().every((ink) => ink === 0)).toBe(true);
});
