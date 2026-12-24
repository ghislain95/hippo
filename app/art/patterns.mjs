// The curves of the patterns: long lines that follow each other like the swell, none crossing
// another. A number gives a drawing, always the same.

/** The size of a drawing, in points. `src/ui/art/patternOf.ts` holds the same. */
export const PATTERN = { width: 640, height: 480 };

/** The number of each drawing, chosen by eye among the first ones. */
export const SEEDS = [6, 9, 12, 15];

/** Between two lines where nothing squeezes them, and the width of a line, in points. */
const GAP = 36;
const STROKE = 1.6;
/** Between two points of a line. */
const STEP = 20;
/** How far a line goes past each side: none ends inside the drawing. */
const PAST = 40;

function randomFrom(seed) {
  let state = seed * 9301 + 49297;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

/** The height of each line of a drawing at `x`: `(rank, x) => y`. */
function swellOf(seed) {
  const random = randomFrom(seed);
  random();
  const phase = random() * 2 * Math.PI;
  const [long, short] = [80 + random() * 45, 40 + random() * 26];
  const [high, low] = [26 + random() * 24, 4 + random() * 7];
  const tilt = (random() - 0.5) * 0.3;
  const pinch = PATTERN.width * (0.2 + random() * 0.6);
  return (rank, x) => {
    // The lines come closer around `pinch`, softly.
    const near = Math.exp(-(((x - pinch) / 170) ** 2));
    return (
      PATTERN.height / 2 +
      rank * GAP * (1 - 0.34 * near) +
      tilt * (x - PATTERN.width / 2) +
      high * Math.sin(x / long + phase + rank * 0.13) +
      low * Math.sin(x / short + phase * 2 - rank * 0.24)
    );
  };
}

/** A smooth line through the middle of each pair of points. */
function pathThrough(points) {
  const [first, ...rest] = points;
  const at = ([x, y]) => `${x} ${y.toFixed(1)}`;
  const curves = rest.slice(0, -1).map(([x, y], index) => {
    const [nextX, nextY] = rest[index + 1];
    return `Q${at([x, y])} ${at([(x + nextX) / 2, (y + nextY) / 2])}`;
  });
  return `M${at(first)}${curves.join('')}`;
}

/** The drawing of a number, as SVG. */
export function patternOf(seed) {
  const { width, height } = PATTERN;
  const swell = swellOf(seed);
  const columns = Array.from(
    { length: (width + 2 * PAST) / STEP + 1 },
    (_, index) => index * STEP - PAST,
  );
  const lines = [];
  for (let rank = -20; rank <= 20; rank += 1) {
    const points = columns.map((x) => [x, swell(rank, x)]);
    if (points.some(([, y]) => y > -STROKE && y < height + STROKE)) {
      lines.push(pathThrough(points));
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">` +
    `<path fill="none" stroke="#000000" stroke-width="${STROKE}" d="${lines.join('')}"/></svg>`
  );
}
