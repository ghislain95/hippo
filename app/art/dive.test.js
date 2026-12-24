/**
 * @jest-environment node
 */
// The line of « Plonger » is two masks stretched to their place, and the mascot follows it by a
// function (dive design D7): that they are the same curve is checked on the images themselves.
const { DIVE_LINE } = require('../src/features/library/dive/DiveLine');
const { crossing } = require('../src/ui/motion/line');

const readPng = require('./readPng');

/** What an eye cannot tell: half the width of the stroke, in points. */
const CLOSE = 0.5;

/** The middle of the stroke and its width in a row of a mask, in points. */
function strokeAt({ width, pixel }, y, unit) {
  let [sum, weight] = [0, 0];
  for (let x = 0; x < width; x += 1) {
    const alpha = pixel(x, y)[3] / 255;
    sum += alpha * (x + 0.5);
    weight += alpha;
  }
  return { middle: sum / weight / unit, width: weight / unit };
}

test.each(['crossing', 'end'])('the line (%s) is the curve that the mascot follows', (part) => {
  const { width, height, margin, across, down } = DIVE_LINE[part];
  const image = readPng(`art/dive-line-${part}.png`);
  const unit = image.height / height;
  expect(image.width / image.height).toBeCloseTo(width / height, 2);

  const rows = Math.floor(down * unit);
  let furthest = 0;
  for (let y = 0; y < rows; y += 1) {
    const share = (y + 0.5) / rows;
    // The crossing goes to the right, the end comes from it.
    const x = part === 'crossing' ? crossing(share) : 1 - crossing(share);
    furthest = Math.max(
      furthest,
      Math.abs(strokeAt(image, y, unit).middle - (margin + x * across)),
    );
  }
  expect(furthest).toBeLessThan(CLOSE);
});

test('both ends of a piece are as wide as the straight parts that they meet', () => {
  for (const part of ['crossing', 'end']) {
    const { height, down } = DIVE_LINE[part];
    const image = readPng(`art/dive-line-${part}.png`);
    const unit = image.height / height;
    const ends = part === 'crossing' ? [0, image.height - 1] : [0, Math.floor(down * unit)];
    for (const y of ends) {
      expect(strokeAt(image, y, unit).width).toBeCloseTo(DIVE_LINE.stroke, 0);
    }
  }
});
