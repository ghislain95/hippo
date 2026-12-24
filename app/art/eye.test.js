// The eyelid is laid by the app on a drawing it knows nothing of but a few numbers
// (`mascotPoses.ts`): they are checked on the images themselves.
const { EYELID, mascotPoses } = require('../src/ui/art/mascotPoses');

const readPng = require('./readPng');

/** The pupil is in ink, nearly black; what is around it, ivory. */
const isInk = ([red, green, blue]) => red + green + blue < 200;

const open = Object.entries(mascotPoses).filter(([, { eye }]) => eye !== null);

test('every pose but the asleep one has its eye open', () => {
  expect(open.map(([pose]) => pose)).toEqual(['awake', 'reading', 'diving']);
});

test.each(open)(
  'the eyelid covers the whole eye of the %s mascot, and nothing else',
  (pose, it) => {
    for (const night of ['', '-night']) {
      const { width, height, pixel } = readPng(`art/mascot-${pose}${night}.png`);
      const unit = height / it.box.height;
      const [x, y] = [it.eye.x * unit, it.eye.y * unit];
      /** The pixels from `from` to `to`, in parts of the radius of the eyelid. */
      const ring = (from, to) => {
        const radius = (EYELID / 2) * unit;
        const pixels = [];
        for (let row = Math.floor(y - radius); row <= y + radius; row += 1) {
          for (let column = Math.floor(x - radius); column <= x + radius; column += 1) {
            const far = Math.hypot(column + 0.5 - x, row + 0.5 - y) / radius;
            if (far >= from && far < to) {
              pixels.push(pixel(column, row));
            }
          }
        }
        return pixels;
      };

      expect(width / height).toBeCloseTo(it.box.width / it.box.height, 2);
      const pupil = ring(0, 0.7).filter(isInk).length / ring(0, 0.7).length;
      expect(pupil).toBeGreaterThan(0.8);
      expect(ring(0.92, 1).filter(isInk)).toEqual([]);
    }
  },
);
