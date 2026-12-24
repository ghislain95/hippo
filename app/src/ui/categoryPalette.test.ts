import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { contrast } from '@/ui/colour';

import tokens from './theme/tokens.json';

describe('A category colour is drawn in the shade of the theme', () => {
  test('Every pair is readable in its theme', () => {
    for (const swatch of CATEGORY_PALETTE) {
      expect(contrast(swatch.light, tokens.colors.light.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(swatch.dark, tokens.colors.dark.surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('CATEGORY_PALETTE', () => {
  // The server holds them (RG-59): changed here, the categories stored would leave the palette.
  test('the stored colours are those of 7 December 2026', () => {
    expect(CATEGORY_PALETTE.map(({ name, stored }) => [name, stored])).toEqual([
      ['Bleu', '#3F71D3'],
      ['Violet', '#895FC9'],
      ['Bleu canard', '#088187'],
      ['Ardoise', '#667789'],
      ['Ocre', '#946F04'],
      ['Orange', '#BC5805'],
      ['Vert', '#32851B'],
      ['Orchidée', '#AD52A7'],
      ['Corail', '#C64955'],
    ]);
  });

  test('nine named colours and their shades, unique, as #RRGGBB in upper case', () => {
    expect(CATEGORY_PALETTE).toHaveLength(9);
    expect(new Set(CATEGORY_PALETTE.map((swatch) => swatch.name)).size).toBe(9);
    const colours = CATEGORY_PALETTE.flatMap(({ stored, light, dark }) => [stored, light, dark]);
    expect(new Set(colours).size).toBe(27);
    for (const colour of colours) {
      expect(colour).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
