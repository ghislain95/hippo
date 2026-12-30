// Makes the images of the app from their vector sources (`make art`, on a Mac), and the manifest that
// says which sources made which images.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { bodies, STRIPS } from '../src/ui/art/mascotCut.ts';
import { stripsOf } from '../src/ui/motion/sway.ts';

import { PATTERN, patternOf, SEEDS } from './patterns.mjs';
import { pngOf } from './png.mjs';

const here = import.meta.dirname;
const assets = join(here, '..', 'assets');

/** Pixels by point: of the screens of iPhone, and of the patterns, soft enough for fewer. */
const [SHARP, SOFT] = [3, 2];

const read = (name) => readFileSync(join(here, name), 'utf8');

/** A drawing with one of its paths, or groups of paths, only. */
function only(svg, id) {
  const [part] = svg.match(new RegExp(`<path id="${id}"[^>]*/>|<g id="${id}"[^]*?</g>`));
  return `${svg.match(/<svg[^>]*>/)[0]}${part}</svg>`;
}

/** The slate of the edge that keeps a drawing in colours apart from the night. */
const EDGE = 'fill="none" stroke="#6E7B85" stroke-linejoin="round"';
/** How wide it is in the unit of each drawing, what its ink hides included: some 2 points are seen. */
const EDGES = { mascot: 7, bottle: 9 };

/** A drawing with its edge, laid under its ink. */
function atNight(svg, width) {
  const outline = svg.match(/<path id="ink"[^>]* d="([^"]*)"/)[1];
  return svg.replace('<path id="ink"', `<path ${EDGE} stroke-width="${width}" d="${outline}"/>$&`);
}

/** The size in pixels of a drawing `height` points high. */
function sized(svg, height, density = SHARP) {
  const [, , , width, tall] = svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).map(Number);
  return {
    width: Math.round((height * density * width) / tall),
    height: Math.round(height * density),
  };
}

/** The two images of a drawing in colours: by day as it is drawn, by night with its edge. */
function onEachGround(name, svg, edge, size) {
  return [
    { name: `art/${name}.png`, svg, ...size(svg) },
    { name: `art/${name}-night.png`, svg: atNight(svg, edge), ...size(svg) },
  ];
}
/** Those of a pose of the mascot. */
const poseOnEachGround = (pose, size) =>
  onEachGround(`mascot-${pose}`, read(`mascot/${pose}.svg`), EDGES.mascot, size);

/** Where the images of a pose that has a body are in its drawing, in pixels: its head, then its strips. */
function piecesOf(body) {
  const { head, strips } = stripsOf(body, body.size, STRIPS);
  return [head, ...strips.map(({ box }) => box)].map((box, place) => ({
    part: place === 0 ? 'head' : place,
    left: Math.round(box.left * SHARP),
    top: Math.round(box.top * SHARP),
    width: Math.round(box.width * SHARP),
    height: Math.round(box.height * SHARP),
  }));
}

/** The largest height of the asleep mascot in the app, in points; `bodies` has those of the others. */
const ASLEEP = 268;

const mascot = [
  ...poseOnEachGround('asleep', (svg) => sized(svg, ASLEEP)),
  ...Object.entries(bodies).flatMap(([pose, body]) => {
    const [width, height] = [body.size.width, body.size.height].map((side) =>
      Math.round(side * SHARP),
    );
    return poseOnEachGround(pose, () => ({ width, height, pieces: piecesOf(body) }));
  }),
];
/** The bottle on the sea of Aujourd'hui, at its largest height in the app, in points. */
const bottle = onEachGround('bottle', read('bottle.svg'), EDGES.bottle, (svg) => sized(svg, 78));
const eyelid = read('mascot/eyelid.svg');
const line = read('ink-line.svg');
const wave = read('wave.svg');
/** The line of « Plonger », in its two pieces. */
const dive = { crossing: read('dive-line.svg'), end: read('dive-line-end.svg') };
/** The ink thread of Aujourd'hui, between two of its blocks. */
const thread = read('ink-thread.svg');
/** The thread of a followed event, over its fifteen mornings. */
const story = read('story-thread.svg');
/** The stroke under the title of a block. */
const stroke = read('ink-stroke.svg');
/** The stroke in the margin of what the user wrote. */
const margin = read('margin-stroke.svg');
/** The sign of a wait, on a whole screen, then in a line. */
const waits = { 'wait-wave': 20, 'wait-wave-small': 10 };
const patterns = SEEDS.map((seed, index) => {
  const svg = patternOf(seed);
  return { name: `art/pattern-${index + 1}.png`, svg, ...sized(svg, PATTERN.height, SOFT) };
});
const square = (name, side) => ({
  name: `icon/${name}.png`,
  svg: read(`icon/${name}.svg`),
  width: side,
  height: side,
});
const icons = ['light', 'dark', 'tinted'].map((name) => square(name, 1024));
/** Those of the launch screen are as wide as the widest iPhone, 440 points: their line ends there. */
const launch = ['splash-light', 'splash-dark'].map((name) => square(name, 440 * SHARP));

const drawings = [
  ...mascot,
  ...bottle,
  { name: 'art/mascot-eyelid.png', svg: eyelid, ...sized(eyelid, 20) },
  ...['above', 'below', 'stroke'].map((part) => ({
    name: `art/ink-line-${part}.png`,
    svg: only(line, part),
    ...sized(line, 52),
  })),
  ...['water', 'edge', 'lines'].map((part) => ({
    name: `art/wave-${part}.png`,
    svg: only(wave, part),
    ...sized(wave, 60),
  })),
  { name: 'art/dive-line-crossing.png', svg: dive.crossing, ...sized(dive.crossing, 208) },
  { name: 'art/dive-line-end.png', svg: dive.end, ...sized(dive.end, 280) },
  { name: 'art/ink-thread.png', svg: thread, ...sized(thread, 72) },
  { name: 'art/story-thread.png', svg: story, ...sized(story, 16) },
  { name: 'art/ink-stroke.png', svg: stroke, ...sized(stroke, 9) },
  { name: 'art/margin-stroke.png', svg: margin, ...sized(margin, 100) },
  ...Object.entries(waits).map(([name, height]) => {
    const svg = read(`${name}.svg`);
    return { name: `art/${name}.png`, svg, ...sized(svg, height) };
  }),
  ...patterns,
  ...icons,
  ...launch,
];

const temporary = mkdtempSync(join(tmpdir(), 'hippo-art-'));
const images = {};
try {
  const list = drawings.map(({ svg, width, height }, index) => {
    const path = join(temporary, `${index}.svg`);
    writeFileSync(path, svg);
    return { svg: path, pixels: join(temporary, `${index}.rgba`), width, height };
  });
  writeFileSync(join(temporary, 'list.json'), JSON.stringify(list));
  execFileSync('swift', [join(here, 'render.swift'), join(temporary, 'list.json')], {
    stdio: 'inherit',
  });

  for (const folder of ['art', 'icon']) {
    mkdirSync(join(assets, folder), { recursive: true });
  }
  list.forEach(({ pixels, width, height }, index) => {
    const { name, pieces } = drawings[index];
    const drawn = readFileSync(pixels);
    if (pieces === undefined) {
      write(name, drawn, width, height);
    }
    for (const { part, ...box } of pieces ?? []) {
      const piece = cut(drawn, width, box);
      write(name.replace('.png', `-${part}.png`), piece, box.width, box.height, drawn);
    }
  });
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

/** The pixels of a part of a drawing, `whole` pixels wide. */
function cut(pixels, whole, { left, top, width, height }) {
  return Buffer.concat(
    Array.from({ length: height }, (_, row) => {
      const start = ((top + row) * whole + left) * 4;
      return pixels.subarray(start, start + width * 4);
    }),
  );
}

function write(name, pixels, width, height, whole) {
  const png = pngOf(pixels, width, height, whole);
  writeFileSync(join(assets, name), png);
  images[name] = { sha256: sha256(png), width, height };
  console.log(`${name}  ${width} x ${height}  ${(png.length / 1000).toFixed(1)} KB`);
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Where the app finds the images of each piece: its bundler wants each name written. */
const pieces = Object.entries(bodies).map(([pose, body]) => {
  const grounds = Object.entries({ light: '', dark: '-night' }).map(([ground, suffix]) => {
    const [head, ...strips] = piecesOf(body).map(
      ({ part }) => `require('../../../assets/art/mascot-${pose}${suffix}-${part}.png'),`,
    );
    return `    ${ground}: {
      head: ${head}
      strips: [
${strips.map((strip) => `        ${strip}\n`).join('')}      ],
    },\n`;
  });
  return `  ${pose}: {\n${grounds.join('')}  },\n`;
});
writeFileSync(
  join(here, '..', 'src', 'ui', 'art', 'mascotPieces.ts'),
  `// Written by \`make art\` (app/art/build.mjs), never by hand.
import type { ImageRequireSource } from 'react-native';

import type { bodies } from './mascotCut';

/** The images of a pose that has a body: its head, then its strips, from the neck to the tail. */
export type Pieces = { head: ImageRequireSource; strips: ImageRequireSource[] };

export const mascotPieces: Record<keyof typeof bodies, Record<'light' | 'dark', Pieces>> = {
${pieces.join('')}};
`,
);

const sources = Object.fromEntries(
  readdirSync(here, { recursive: true })
    .filter((name) => /\.(svg|swift|mjs)$/.test(name))
    .sort()
    .map((name) => [name, sha256(readFileSync(join(here, name)))]),
);
writeFileSync(join(here, 'manifest.json'), `${JSON.stringify({ sources, images }, null, 2)}\n`);
