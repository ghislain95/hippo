import type { Pose } from '@/ui/art/mascotPoses';
import { mix } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';
import type { Theme } from '@/ui/theme/theme';

/**
 * A part of the day (today-scene design D1): what the mascot of Aujourd'hui does then, and a look its
 * scene has at one hour of it. Between two, it mixes them (`lookAt`).
 */
export type Moment = 'night' | 'dawn' | 'morning' | 'afternoon' | 'evening' | 'dusk';

/** When the mascot takes the pose of each, in minutes since midnight. The night lasts until the first. */
const STARTS: [from: number, Moment][] = [
  [6 * 60, 'dawn'],
  [7 * 60 + 30, 'morning'],
  [11 * 60, 'afternoon'],
  [18 * 60, 'evening'],
  [20 * 60, 'dusk'],
  [21 * 60 + 30, 'night'],
];

/** By the clock of the phone, not of Paris: the light is the one the user sees. */
function minuteOf(now: number): number {
  const date = new Date(now);
  return date.getHours() * 60 + date.getMinutes();
}

export function momentAt(now: number): Moment {
  const minute = minuteOf(now);
  return STARTS.findLast(([from]) => minute >= from)?.[1] ?? 'night';
}

/** What the mascot does at each moment, whatever the theme. */
export const poses: Record<Moment, Pose> = {
  night: 'asleep',
  dawn: 'awake',
  morning: 'awake',
  afternoon: 'reading',
  evening: 'awake',
  dusk: 'awake',
};

/** Ink on a light sky, ivory on a dark one; ivory on the water at every hour. */
const WRITTEN = { light: tokens.colors.light.text, dark: tokens.colors.dark.text };
export const ON_WATER = WRITTEN.dark;

/** How opaque the near sea is: the mascot shows a little through it. */
export const WATER = 0.95;

export type Look = {
  /** What the sky is: for the mascot, the edge of the waves and the status bar. */
  ground: 'light' | 'dark';
  /** The colour of what is written on the sky, readable on `sky.top` only. */
  written: string;
  /** `top` is held down to under the date; the gradient starts below it. */
  sky: { top: string; horizon: string };
  sea: { far: string; middle: string; near: string };
  /** The sun, or the moon. */
  sun: string;
};

function look(
  ground: Look['ground'],
  [top, horizon]: [string, string],
  [far, middle, near]: [string, string, string],
  sun: string,
): Look {
  return {
    ground,
    written: WRITTEN[ground],
    sky: { top, horizon },
    sea: { far, middle, near },
    sun,
  };
}

const NIGHT = look('dark', ['#14191F', '#1C232B'], ['#2A4A50', '#223E45', '#1B333A'], '#F5F2EB');

/**
 * The colours of a drawing, not of the theme: nothing else takes them, but « Plonger » its water
 * (`features/library/dive/light.ts`). Any change goes through the contrasts of `moments.test.ts`. In
 * the dark theme the sky is dark at every hour, and the hour tints its horizon.
 */
const LOOKS: Record<Theme['scheme'], Record<Moment, Look>> = {
  light: {
    night: NIGHT,
    dawn: look('dark', ['#4A5660', '#D9B8A0'], ['#4E7F7D', '#3A6C6B', '#2A5657'], '#E8C58A'),
    morning: look('light', ['#F5F2EB', '#F5F2EB'], ['#6FA59E', '#478985', '#2F6F6D'], '#C89B3C'),
    afternoon: look('light', ['#F5F2EB', '#F0E4CE'], ['#79AFA6', '#4C908A', '#2F6F6D'], '#C89B3C'),
    evening: look('light', ['#F0DFC2', '#F5E3CF'], ['#4F8580', '#397370', '#2B6260'], '#D95338'),
    dusk: look('dark', ['#2F3843', '#9A6A5C'], ['#35656A', '#29545A', '#20474B'], '#E8A96B'),
  },
  dark: {
    night: NIGHT,
    dawn: look('dark', ['#1C232B', '#5C4A48'], ['#2F5558', '#274A4E', '#1F3D42'], '#E8C58A'),
    morning: look('dark', ['#1C232B', '#2F4A4E'], ['#34605F', '#2A5152', '#214345'], '#C89B3C'),
    afternoon: look('dark', ['#1C232B', '#3A5254'], ['#376664', '#2C5656', '#224748'], '#C89B3C'),
    evening: look('dark', ['#1C232B', '#5A3F38'], ['#2F5759', '#274B4F', '#1F3F43'], '#D95338'),
    dusk: look('dark', ['#171D24', '#4A3634'], ['#2C5055', '#24464B', '#1D393E'], '#E8A96B'),
  },
};

export function lookOf(moment: Moment, scheme: Theme['scheme']): Look {
  return LOOKS[scheme][moment];
}

/** When the scene has the look of each, whole, in minutes since midnight (living-today design D2). */
const HOURS: [at: number, Moment][] = [
  [0, 'night'],
  [5 * 60, 'night'],
  [6 * 60 + 40, 'dawn'],
  [8 * 60 + 40, 'morning'],
  [14 * 60, 'afternoon'],
  [18 * 60 + 30, 'evening'],
  [20 * 60 + 35, 'dusk'],
  [22 * 60, 'night'],
  [24 * 60, 'night'],
];

/**
 * When what is written on the sky of the light theme turns from ivory to ink, then back. Its top goes
 * through greys where neither is readable: it goes to `from`, then on from `to`, at once.
 */
const TURNS = [
  { at: 7 * 60 + 10, from: '#636C74', to: '#868D91' },
  { at: 19 * 60 + 44, from: '#918D84', to: '#6B6C6B' },
];

/** The look of a minute of the day, between those of the two hours around it. */
export function lookAt(now: number, scheme: Theme['scheme']): Look {
  const minute = minuteOf(now);
  const next = HOURS.findIndex(([at]) => at > minute);
  const [[start, before], [end, after]] = [HOURS[next - 1]!, HOURS[next]!];
  const [one, other] = [lookOf(before, scheme), lookOf(after, scheme)];
  const between = (from: string, to: string, since = start, until = end) =>
    mix(from, to, (minute - since) / (until - since));

  const turn =
    one.ground === other.ground ? undefined : TURNS.find(({ at }) => at > start && at < end);
  const turned = turn !== undefined && minute >= turn.at;
  const top =
    turn === undefined
      ? between(one.sky.top, other.sky.top)
      : turned
        ? between(turn.to, other.sky.top, turn.at)
        : between(one.sky.top, turn.from, start, turn.at);
  return look(
    turned ? other.ground : one.ground,
    [top, between(one.sky.horizon, other.sky.horizon)],
    [
      between(one.sea.far, other.sea.far),
      between(one.sea.middle, other.sea.middle),
      between(one.sea.near, other.sea.near),
    ],
    between(one.sun, other.sun),
  );
}

/** The way of the sun, in minutes since midnight: from under the far sea, up, across, and back. */
const SUN = { out: 4 * 60 + 30, rises: 5 * 60, sets: 19 * 60 + 35, gone: 20 * 60 + 5 };
/** The moon comes out as the sun has gone, and is gone as it comes out; in between, it stays there. */
const MOON = { across: 0.26, up: 0.67, risen: 21 * 60 + 35, sinks: 3 * 60 };

/** How far along its way something is at a minute, from 0 before it starts to 1 once it is there. */
const partOf = (minute: number, from: number, to: number) =>
  Math.min(Math.max((minute - from) / (to - from), 0), 1);

/**
 * The sun, or the moon, and where its middle is: `across` is a part of the width of the scene, `up`
 * goes from 0 on the horizon to 1 at its highest, and down to -1 where nothing of it is seen over the
 * far sea: one takes there the place of the other. The scene says how high that is: under the date,
 * never behind it, where nothing written would be readable.
 */
export type Sun = { body: 'sun' | 'moon'; across: number; up: number };

export function sunAt(now: number): Sun {
  const minute = minuteOf(now);
  if (minute >= SUN.out && minute < SUN.gone) {
    const part = partOf(minute, SUN.rises, SUN.sets);
    const under = partOf(minute, SUN.sets, SUN.gone) + 1 - partOf(minute, SUN.out, SUN.rises);
    // On the horizon, the sine is a hair off zero.
    const over = part === 1 ? 0 : Math.sin(Math.PI * part);
    return { body: 'sun', across: 0.25 + 0.45 * part, up: over - under };
  }
  const there =
    minute < SUN.out
      ? 1 - partOf(minute, MOON.sinks, SUN.out)
      : partOf(minute, SUN.gone, MOON.risen);
  return { body: 'moon', across: MOON.across, up: there * (MOON.up + 1) - 1 };
}

/** How bright the stars are, from 0 to 1: they come once the sun has set, and go as it rises. */
export function starsAt(now: number): number {
  const minute = minuteOf(now);
  return partOf(minute, SUN.sets, 21 * 60 + 5) + 1 - partOf(minute, 4 * 60, 5 * 60 + 30);
}
