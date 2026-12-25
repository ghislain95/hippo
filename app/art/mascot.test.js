/**
 * @jest-environment node
 */
// The body of the mascot is images cut by `make art` (living-today design D1): that they are the strips
// that the app moves, at their place, is checked on the images themselves.
const { bodies, STRIPS } = require('../src/ui/art/mascotCut');
const { mascotPieces } = require('../src/ui/art/mascotPieces');
const { stripsOf } = require('../src/ui/motion/sway');

const manifest = require('./manifest.json');
const readPng = require('./readPng');

/** Pixels by point. */
const SHARP = 3;

const drawings = Object.keys(bodies).flatMap((pose) => [
  [pose, pose, 'light'],
  [`${pose}-night`, pose, 'dark'],
]);

/** Its head, then its strips: the image of each, and its place in the drawing, in points. */
function piecesOf(name, pose) {
  const { head, strips } = stripsOf(bodies[pose], bodies[pose].size, STRIPS);
  return [head, ...strips.map(({ box }) => box)].map((box, place) => ({
    image: `art/mascot-${name}-${place === 0 ? 'head' : place}.png`,
    box,
  }));
}

test.each(drawings)(
  'the images of the mascot (%s) are the strips that the app moves',
  (name, pose) => {
    const pieces = piecesOf(name, pose);
    const made = Object.keys(manifest.images).filter((image) =>
      new RegExp(`^art/mascot-${name}(-head|-\\d+)?\\.png$`).test(image),
    );
    // Its whole drawing is not there beside them.
    expect(made.sort()).toEqual(pieces.map(({ image }) => image).sort());

    for (const { image, box } of pieces) {
      const { width, height } = manifest.images[image];
      // Whole pixels: a piece is shown as it is cut, neither moved nor stretched.
      expect(box.width * SHARP).toBeCloseTo(width, 5);
      expect(box.height * SHARP).toBeCloseTo(height, 5);
      expect(Math.abs(box.left * SHARP - Math.round(box.left * SHARP))).toBeLessThan(1e-5);
      expect(Math.abs(box.top * SHARP - Math.round(box.top * SHARP))).toBeLessThan(1e-5);
    }
  },
);

test.each(drawings)(
  'each piece of the mascot (%s) has the first points of the next one',
  (name, pose) => {
    const pieces = piecesOf(name, pose).map(({ image, box }) => ({
      ...readPng(image),
      left: Math.round(box.left * SHARP),
      top: Math.round(box.top * SHARP),
    }));
    let inked = 0;
    pieces.slice(1).forEach((next, before) => {
      const piece = pieces[before];
      const [ends, others] = [piece, next].map(({ left, top, width, height }) => ({
        right: left + width,
        bottom: top + height,
      }));
      const different = [];
      for (
        let y = Math.max(piece.top, next.top);
        y < Math.min(ends.bottom, others.bottom);
        y += 1
      ) {
        for (
          let x = Math.max(piece.left, next.left);
          x < Math.min(ends.right, others.right);
          x += 1
        ) {
          const [here, there] = [piece, next].map(({ pixel, left, top }) =>
            pixel(x - left, y - top),
          );
          if (String(here) !== String(there)) {
            different.push([x, y]);
          }
          inked += here[3] === 255 ? 1 : 0;
        }
      }
      expect(different).toEqual([]);
    });
    expect(inked).toBeGreaterThan(0);
  },
);

test.each(drawings)(
  'the app finds each piece of the mascot (%s) in its order',
  (name, pose, ground) => {
    const { head, strips } = mascotPieces[pose][ground];
    const files = [head, ...strips].map(({ testUri }) => testUri.replace(/^.*\/assets\//, ''));

    expect(files).toEqual(piecesOf(name, pose).map(({ image }) => image));
  },
);
