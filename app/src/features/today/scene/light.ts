import tokens from '@/ui/theme/tokens.json';

import type { Sun } from './moments';

/**
 * Which lights move (living-today design D3, D9): any of them is drawn still instead, if the iPhone
 * cannot afford it.
 */
export const LIVELY = { stars: true, glitter: true, shade: true };

/**
 * What passes in the water by day, at its darkest. It darkens: under what is written there is no room to
 * lighten the water, and what is between two bands then reads as light.
 */
export const SHADE = { colour: tokens.colors.light.text, opacity: 0.14 };

/** How bright the glitter is, once the sun or the moon is a third of the way up. */
const GLITTER = 0.75;

/** Little by little from the horizon: nothing under it, all of it from a third of the way up. */
const riseOf = ({ up }: Sun) => Math.min(Math.max(3 * up, 0), 1);

/** How strong the shade is, from 0 to 1: none by night, where it would not be seen. */
export const shadeOf = (sun: Sun) => (sun.body === 'sun' ? riseOf(sun) : 0);

/** How opaque the glitter is. */
export const glitterOf = (sun: Sun) => GLITTER * riseOf(sun);
