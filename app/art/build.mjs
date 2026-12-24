// Makes the images of the app from their vector sources (`make art`, on a Mac), and the manifest that
// says which sources made which images.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

/** The slate of the edge that keeps the mascot apart from the night, and its width, half hidden. */
const EDGE = 'fill="none" stroke="#6E7B85" stroke-width="7" stroke-linejoin="round"';

/** The mascot with its edge, laid under its ink. */
function atNight(svg) {
  const outline = svg.match(/<path id="ink"[^>]* d="([^"]*)"/)[1];
  return svg.replace('<path id="ink"', `<path ${EDGE} d="${outline}"/>$&`);
}

/** The size in pixels of a drawing `height` points high. */
function sized(svg, height, density = SHARP) {
  const [, , , width, tall] = svg.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/).map(Number);
  return {
    width: Math.round((height * density * width) / tall),
    height: Math.round(height * density),
  };
}

/** The largest height of each pose in the app, in points. */
const poses = { awake: 268, asleep: 268, reading: 268, diving: 200 };

const mascot = Object.entries(poses).flatMap(([pose, height]) => {
  const svg = read(`mascot/${pose}.svg`);
  return [
    { name: `art/mascot-${pose}.png`, svg, ...sized(svg, height) },
    { name: `art/mascot-${pose}-night.png`, svg: atNight(svg), ...sized(svg, height) },
  ];
});
const eyelid = read('mascot/eyelid.svg');
const line = read('ink-line.svg');
const wave = read('wave.svg');
/** The line of « Plonger », in its two pieces. */
const dive = { crossing: read('dive-line.svg'), end: read('dive-line-end.svg') };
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
    const { name } = drawings[index];
    const png = pngOf(readFileSync(pixels), width, height);
    writeFileSync(join(assets, name), png);
    images[name] = { sha256: sha256(png), width, height };
    console.log(`${name}  ${width} x ${height}  ${(png.length / 1000).toFixed(1)} KB`);
  });
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

const sources = Object.fromEntries(
  readdirSync(here, { recursive: true })
    .filter((name) => /\.(svg|swift|mjs)$/.test(name))
    .sort()
    .map((name) => [name, sha256(readFileSync(join(here, name)))]),
);
writeFileSync(join(here, 'manifest.json'), `${JSON.stringify({ sources, images }, null, 2)}\n`);
