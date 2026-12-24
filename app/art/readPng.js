// Reads the pixels of an image back, for the tests: as `png.mjs` writes them, a palette and no filter.
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { inflateSync } = require('node:zlib');

/** The size of an image of `assets/`, and the red, green, blue and alpha of each of its pixels. */
module.exports = function readPng(name) {
  const png = readFileSync(path.resolve('assets', name));
  const parts = {};
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    const data = png.subarray(at + 8, at + 8 + png.readUInt32BE(at));
    parts[png.toString('latin1', at + 4, at + 8)] = data;
  }
  const [width, height] = [parts.IHDR.readUInt32BE(0), parts.IHDR.readUInt32BE(4)];
  const rows = inflateSync(parts.IDAT);
  const pixel = (x, y) => {
    const colour = rows[y * (width + 1) + x + 1];
    return [...parts.PLTE.subarray(colour * 3, colour * 3 + 3), parts.tRNS?.[colour] ?? 255];
  };
  return { width, height, pixel };
};
