import tokens from './theme/tokens.json';

/**
 * What is written on a picture, the same in both themes: ivory, on ink laid behind the text itself
 * (today-scene design D7). The picture may be white, so never without `INK`.
 */
export const ON_PICTURE = tokens.colors.dark.text;

/** The ink at 72 %: on a white picture, ivory still reads at 5.6:1; 66 % is the least for 4.5:1. */
export const INK = `${tokens.colors.light.text}B8`;

/** The same ink, whole: the ground of a card that ends on it. */
export const INK_GROUND = tokens.colors.light.text;

/** From the bare picture to `INK`, right above the text: no letter may stand on it. */
export const INK_FADE = `linear-gradient(to bottom, ${tokens.colors.light.text}00, ${INK})`;
