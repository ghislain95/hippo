// What the dawn of a previous morning is drawn with (bare-screens design D6). Pure.
import type { Sea } from '@/ui/art/Wave';
import { EDITION_SEA, type SeaLook } from '@/ui/art/water';
import { mix } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';
import type { Theme } from '@/ui/theme/theme';

/**
 * The four skies, by the number of the day: two mornings that follow each other never have the same. The
 * colours of a drawing, not of the theme: any change goes through the contrasts of `dawnLook.test.ts`.
 */
const SKIES: Record<Theme['scheme'], readonly [string, string, string, string]> = {
  light: ['#E8D3AE', '#E9C3A2', '#DDBFB4', '#C9CFC4'],
  dark: ['#57481E', '#65351F', '#4B3346', '#2F4540'],
};

/** The same vermilion in both themes, and what is left of it once it is down, the sky showing through. */
const SUN = tokens.colors.light.signal;
const FADED = { colour: '#9E6255', opacity: 0.8 };

/** The water of an edition that is read: greyer than the one of a morning (`EDITION_SEA`). */
const STILL_WATER: Record<Theme['scheme'], string> = { light: '#53737A', dark: '#2E3B42' };

/** How far over the horizon the top of the sun is, in points: down, then from no event to the most. */
const OVER = { down: 16, least: 24, most: 58 };
/** With this many events and more, the sun is at its highest. */
const MOST_EVENTS = 9;

export type DawnLook = {
  sky: string;
  sun: string;
  /** How far over the horizon the top of the sun is, in points. */
  over: number;
  /** What the title and the number of events are written on, in `ON_WATER`. */
  water: string;
  /** What `Wave` draws the water with; `written` is the colour of the date too. */
  sea: SeaLook;
  /** Which wave: two mornings that follow each other have not the same swell. Both are opaque. */
  wave: Exclude<Sea, 'near'>;
};

/** The dawn of the edition of `date` (`YYYY-MM-DD`). */
export function dawnLook(
  date: string,
  events: number,
  read: boolean,
  scheme: Theme['scheme'],
): DawnLook {
  const day = Number(date.slice(-2));
  // A day that is no date never gets here; it would have the first sky.
  const sky = SKIES[scheme][day % 4] ?? SKIES[scheme][0];
  const morning = EDITION_SEA[scheme];
  const water = read ? STILL_WATER[scheme] : morning.sea.near;
  return {
    sky,
    sun: read ? mix(sky, FADED.colour, FADED.opacity) : SUN,
    over: read
      ? OVER.down
      : OVER.least + ((OVER.most - OVER.least) * Math.min(events, MOST_EVENTS)) / MOST_EVENTS,
    water,
    sea: { ...morning, sea: { far: water, middle: water, near: water } },
    wave: day % 2 === 0 ? 'far' : 'middle',
  };
}
