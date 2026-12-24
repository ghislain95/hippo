/**
 * @jest-environment node
 */
// The sea of Aujourd'hui is three masks moved over one period (today-scene design D2), and the strip
// that follows it ends on the other side of the ink line (D5): what the app counts on, checked on the
// images themselves.
const { WAVE } = require('../src/features/today/scene/Wave');
const { INK_LINE } = require('../src/ui/art/InkLine');

const manifest = require('./manifest.json');
const readPng = require('./readPng');

const MASKS = ['water', 'edge', 'lines'];
/** Of 255: what the palette of the images may change, which no eye tells. */
const CLOSE = 8;

const alphaOf = (name) => {
  const { width, height, pixel } = readPng(`art/${name}.png`);
  return { width, height, alpha: (x, y) => pixel(x, y)[3] };
};
/** The first row where a mask is more there than not, in a column. */
const topOf = ({ height, alpha }, x) => {
  for (let y = 0; y < height; y += 1) {
    if (alpha(x, y) > 127) {
      return y;
    }
  }
  return height;
};

test.each(MASKS)('the wave (%s) comes back to itself after one period', (mask) => {
  const { width, height, alpha } = alphaOf(`wave-${mask}`);
  const period = (WAVE.period * width) / WAVE.width;
  expect(width / height).toBeCloseTo(WAVE.width / WAVE.height);
  expect(Number.isInteger(period)).toBe(true);

  let furthest = 0;
  let halfway = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width - period; x += 1) {
      furthest = Math.max(furthest, Math.abs(alpha(x, y) - alpha(x + period, y)));
      halfway = Math.max(halfway, Math.abs(alpha(x, y) - alpha(x + period / 2, y)));
    }
  }
  expect(furthest).toBeLessThanOrEqual(CLOSE);
  // And not before: `period` is one swell, not several.
  expect(halfway).toBeGreaterThan(CLOSE);
});

test('the water is under its edge, whole at its bottom and never cut at its top', () => {
  const [water, edge, lines] = MASKS.map((mask) => alphaOf(`wave-${mask}`));
  let sum = 0;
  for (let x = 0; x < water.width; x += 1) {
    expect(edge.alpha(x, 0) + water.alpha(x, 0)).toBe(0);
    expect(water.alpha(x, water.height - 1)).toBe(255);
    // Where the water begins, its edge covers it.
    expect(edge.alpha(x, topOf(water, x))).toBeGreaterThan(255 - CLOSE);
    expect(topOf(edge, x)).toBeLessThan(topOf(water, x));
    expect(lines.alpha(x, topOf(water, x))).toBe(0);
    sum += topOf(water, x);
  }
  // `line` is the height the water swells around: the scene lays a wave by it.
  const scale = water.height / WAVE.height;
  const wholePeriods = Math.floor(WAVE.width / WAVE.period);
  expect(wholePeriods).toBeGreaterThanOrEqual(1);
  expect(Math.abs(sum / water.width / scale - WAVE.line)).toBeLessThan(1);
});

test('the two sides of the ink line fill the whole, and meet under its stroke', () => {
  const [above, below, stroke] = ['above', 'below', 'stroke'].map((side) =>
    alphaOf(`ink-line-${side}`),
  );
  expect(manifest.images['art/ink-line-above.png']).toMatchObject({
    width: stroke.width,
    height: stroke.height,
  });

  for (let x = 0; x < stroke.width; x += 1) {
    expect([x, above.alpha(x, 0), below.alpha(x, 0)]).toEqual([x, 255, 0]);
    expect([x, above.alpha(x, stroke.height - 1), below.alpha(x, stroke.height - 1)]).toEqual([
      x,
      0,
      255,
    ]);
    for (let y = 0; y < stroke.height; y += 1) {
      if (above.alpha(x, y) !== 255 && below.alpha(x, y) !== 255) {
        expect(stroke.alpha(x, y)).toBeGreaterThan(255 - CLOSE);
      }
    }
  }
});

test('the ink line goes as far down as the header of a page counts on', () => {
  const { width, height, alpha } = alphaOf('ink-line-stroke');
  expect(width / height).toBeCloseTo(INK_LINE.width / INK_LINE.height, 1);

  let lowest = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      lowest = alpha(x, y) > CLOSE ? y + 1 : lowest;
    }
  }

  const end = (lowest * INK_LINE.width) / width;
  expect(end).toBeLessThanOrEqual(INK_LINE.lowest);
  // Nor much less: the bar would keep the colour of a header that is gone.
  expect(end).toBeGreaterThan(INK_LINE.lowest - 2);
});
