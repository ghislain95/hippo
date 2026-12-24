// What is written on a picture (today-scene design D7), computed on what is really laid under it.
import { contrast } from '@/ui/colour';

import { INK, INK_FADE, ON_PICTURE } from './onPicture';

/** React Native's own reading of a gradient: one it does not understand is dropped, with no error. */
const { default: readGradient } = jest.requireActual<{
  default: (value: string) => { colorStops: { color: unknown; position: unknown }[] }[];
}>('react-native/Libraries/StyleSheet/processBackgroundImage');

const channels = (hex: string) =>
  [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));

/** What is seen of `picture` under a coat written `#RRGGBBAA`. */
function under(coat: string, picture: string): string {
  const share = Number.parseInt(coat.slice(7), 16) / 255;
  const below = channels(picture);
  const seen = channels(coat).map((value, i) =>
    Math.round(value * share + (below[i] ?? 0) * (1 - share)),
  );
  return `#${seen.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

describe("The large cards of Aujourd'hui carry their title on their cover", () => {
  test('A title is readable on a white picture', () => {
    for (const picture of ['#FFFFFF', '#000000']) {
      expect(contrast(ON_PICTURE, under(INK, picture))).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('the fade above it goes from nothing to that ink, without another colour', () => {
    expect(INK_FADE.match(/#\w+/g)).toEqual([`${INK.slice(0, 7)}00`, INK]);
    expect(INK_FADE).toMatch(/^linear-gradient\(to bottom,/);
    expect(readGradient(INK_FADE).map(({ colorStops }) => colorStops.length)).toEqual([2]);
  });
});
