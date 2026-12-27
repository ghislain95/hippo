/**
 * @jest-environment node
 */
// The thread of a followed event is one image under dots that are placed by a count of steps (ink-drawings,
// news-screens design D1): that its ink passes under each of them is checked on the image itself.
const { STORY_THREAD } = require('../src/ui/art/StoryThread');

const readPng = require('./readPng');

const image = readPng('art/story-thread.png');
const alpha = (x, y) => image.pixel(x, y)[3] / 255;
const columns = Array.from({ length: image.width }, (_, x) =>
  Array.from({ length: image.height }, (__, y) => alpha(x, y)),
);
const inkOf = (line) => line.reduce((sum, ink) => sum + ink, 0);
const unit = image.height / STORY_THREAD.height;

test('The ink passes under each morning', () => {
  const middleOf = (column) =>
    column.reduce((sum, ink, y) => sum + ink * (y + 0.5), 0) / inkOf(column) / unit;
  for (let step = 0; step <= STORY_THREAD.steps; step += 1) {
    const x = Math.min(image.width - 1, Math.round((step * image.width) / STORY_THREAD.steps));
    expect(Math.abs(middleOf(columns[x]) - STORY_THREAD.height / 2)).toBeLessThan(1);
  }
  // Without a gap, from the first to the last.
  expect(columns.every((column) => inkOf(column) / unit > 1.5)).toBe(true);
  // Above and below, the edges of the image are clear.
  expect(columns.every((column) => column[0] === 0 && column.at(-1) === 0)).toBe(true);
});
