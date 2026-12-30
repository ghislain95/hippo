// The bottle on the sea of Aujourd'hui is laid by the app from the frame of its drawing
// (`features/today/scene/sceneSizes.ts`): the two are compared on the images themselves.
const { BOTTLE } = require('../src/features/today/scene/sceneSizes');

const readPng = require('./readPng');

describe.each(['art/bottle.png', 'art/bottle-night.png'])('%s', (name) => {
  const { width, height, pixel } = readPng(name);
  const seen = (x, y) => pixel(x, y)[3] > 0;
  const rows = Array.from({ length: height }, (_, y) => y);
  const columns = Array.from({ length: width }, (_, x) => x);

  test('it has the proportions the app gives it, sharp at its largest', () => {
    expect(height).toBe(3 * BOTTLE.most);
    expect(width).toBe(Math.round((height * BOTTLE.box.width) / BOTTLE.box.height));
  });

  test('nothing of it is cut by its frame', () => {
    expect(rows.some((y) => seen(0, y) || seen(width - 1, y))).toBe(false);
    expect(columns.some((x) => seen(x, 0) || seen(x, height - 1))).toBe(false);
  });

  test('a third of it is under the water', () => {
    const drawn = rows.filter((y) => columns.some((x) => pixel(x, y)[3] > 127));
    const [top, foot] = [drawn[0], drawn.at(-1) + 1];
    const under = (foot - BOTTLE.over * height) / (foot - top);
    expect(under).toBeGreaterThan(0.3);
    expect(under).toBeLessThan(0.37);
  });
});
