/**
 * @jest-environment node
 */
// The images are made by hand on a Mac (`make art`, art-direction design D2): here, and in the CI,
// what is checked is that they still go with their sources.
const { createHash } = require('node:crypto');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

const manifest = require('./manifest.json');
const readPng = require('./readPng');

const [sources, assets] = [path.resolve('art'), path.resolve('assets')];
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const filesOf = (folder, kept) =>
  readdirSync(folder, { recursive: true })
    .filter((name) => kept.test(name))
    .sort();
const images = Object.entries(manifest.images);

test('the images were made from the sources as they are now', () => {
  const now = filesOf(sources, /\.(svg|swift|mjs)$/).map((name) => [
    name,
    sha256(path.join(sources, name)),
  ]);

  // Red: run `make art` on a Mac, then commit the sources, the images and the manifest together.
  expect(Object.fromEntries(now)).toEqual(manifest.sources);
});

test('no image was changed, added nor removed by hand', () => {
  const now = filesOf(assets, /^(art|icon)\/.*\.png$/);

  expect(now).toEqual(Object.keys(manifest.images).sort());
  for (const [name, { sha256: made }] of images) {
    expect([name, sha256(path.join(assets, name))]).toEqual([name, made]);
  }
});

test('an image has the size the manifest tells', () => {
  for (const [name, { width, height }] of images) {
    const png = readFileSync(path.join(assets, name));
    expect([name, png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([name, width, height]);
  }
});

test('all the drawings together weigh less than 2 MB', () => {
  const weights = images.map(([name]) => readFileSync(path.join(assets, name)).length);

  expect(weights.reduce((sum, weight) => sum + weight, 0)).toBeLessThan(2_000_000);
});

test('no part of a pattern is empty, as small as a row of the Bibliothèque shows', () => {
  // 44 points at half size, two pixels a point.
  const side = 44 * 2 * 2;
  const patterns = images.filter(([name]) => name.startsWith('art/pattern-'));
  expect(patterns).toHaveLength(4);

  for (const [name] of patterns) {
    const { width, height, pixel } = readPng(name);
    // How far up from each point the last line is, along each column.
    for (let x = 0; x < width; x += 8) {
      let since = 0;
      for (let y = 0; y < height; y += 1) {
        since = pixel(x, y)[3] > 127 ? 0 : since + 1;
        // Two lines at least from the top to the bottom of the smallest frame.
        expect(since).toBeLessThan(side / 2);
      }
    }
  }
});
