import { CATEGORY_PALETTE } from '@/ui/categoryPalette';

import { SIXTEEN } from './__fixtures__/builders';
import { lookOf } from './looks';

test('each topic of the catalogue has its own symbol, in a colour of the palette', () => {
  const looks = SIXTEEN.map(([key]) => lookOf(key));

  expect(new Set(looks.map(({ symbol }) => symbol)).size).toBe(16);
  const palette = CATEGORY_PALETTE.map(({ stored }) => stored);
  for (const { colour } of looks) {
    expect(palette).toContain(colour);
  }
});

test('a topic of the user has one, a key this version does not know too', () => {
  expect(lookOf('later')).toEqual(lookOf(null));
  expect(lookOf('constructor')).toEqual(lookOf(null));
  expect(SIXTEEN.map(([key]) => lookOf(key).symbol)).not.toContain(lookOf(null).symbol);
});
