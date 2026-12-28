/**
 * @jest-environment node
 */
// The stroke under the title of a block is one image, that the app cuts as it draws it (touch-and-depth
// design D5): its size is told twice, and an image cut short would only be seen on a screen.
const { STROKE } = require('../src/ui/motion/stroke');

const readPng = require('./readPng');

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
