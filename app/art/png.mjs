// Writes pixels as a PNG with a palette: a byte by pixel at most, where the drawings have few colours.
import { Buffer } from 'node:buffer';
import { crc32, deflateSync } from 'node:zlib';

/** What the palette of a PNG holds. */
const MOST = 256;
/** From this share of the pixels, a colour is flat: it is kept as it is. */
const FLAT = 0.001;

/** The colours of a drawing, by their four bytes: how many pixels have each. */
function coloursOf(pixels) {
  const counts = new Map();
  for (let at = 0; at < pixels.length; at += 4) {
    const colour = pixels.readUInt32BE(at);
    counts.set(colour, (counts.get(colour) ?? 0) + 1);
  }
  return counts;
}

const channels = (colour) => [24, 16, 8, 0].map((shift) => (colour >>> shift) & 255);

/**
 * The colour of the palette for each colour of a drawing. Over 256, those of the edges, where two
 * colours melt, are brought together with their nearest ones, by the smallest step that is enough.
 */
function groupsOf(counts, total) {
  for (let step = 1; ; step += 1) {
    const groups = new Map();
    for (const [colour, count] of counts) {
      const flat = step === 1 || count >= total * FLAT;
      const key = flat
        ? `flat ${colour}`
        : channels(colour)
            .map((channel) => Math.round(channel / step))
            .join();
      const group = groups.get(key) ?? { colours: [], count: 0, sums: [0, 0, 0, 0] };
      group.colours.push(colour);
      group.count += count;
      channels(colour).forEach((channel, index) => (group.sums[index] += channel * count));
      groups.set(key, group);
    }
    if (groups.size <= MOST) {
      return [...groups.values()].map(({ colours, count, sums }) => ({
        colours,
        mean: sums.map((sum) => sum / count),
      }));
    }
  }
}

/** A PNG wants colours that are not premultiplied. */
function straight([red, green, blue, alpha]) {
  const whole = (channel) => (alpha === 0 ? 0 : Math.min(255, Math.round((channel * 255) / alpha)));
  return [whole(red), whole(green), whole(blue), Math.round(alpha)];
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const [size, check] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(data.length);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, check]);
}

/**
 * The PNG of a drawing, from its rows of premultiplied RGBA; of a part of a `whole` one, in the very
 * colours that it has there.
 */
export function pngOf(pixels, width, height, whole = pixels) {
  const used = coloursOf(pixels);
  // The colours that are not opaque first: the PNG tells the alpha of those only.
  const palette = groupsOf(coloursOf(whole), whole.length / 4)
    .filter(({ colours }) => colours.some((colour) => used.has(colour)))
    .map(({ colours, mean }) => ({ colours, entry: straight(mean) }))
    .sort((a, b) => a.entry[3] - b.entry[3] || a.colours[0] - b.colours[0]);
  const places = new Map(
    palette.flatMap(({ colours }, place) => colours.map((colour) => [colour, place])),
  );

  // Each row starts with the number of its filter: none.
  const rows = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rows[y * (width + 1) + x + 1] = places.get(pixels.readUInt32BE((y * width + x) * 4));
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 3], 8);
  const alphas = palette.map(({ entry }) => entry[3]).filter((alpha) => alpha < 255);
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('sRGB', Buffer.from([0])),
    chunk('PLTE', Buffer.from(palette.flatMap(({ entry }) => entry.slice(0, 3)))),
    ...(alphas.length === 0 ? [] : [chunk('tRNS', Buffer.from(alphas))]),
    chunk('IDAT', deflateSync(rows, { level: 9, memLevel: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
