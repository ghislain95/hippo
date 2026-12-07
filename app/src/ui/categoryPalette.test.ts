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
  test('nine named pairs, unique, as #RRGGBB in upper case', () => {
    expect(CATEGORY_PALETTE).toHaveLength(9);
    expect(new Set(CATEGORY_PALETTE.map((swatch) => swatch.name)).size).toBe(9);
    const colours = CATEGORY_PALETTE.flatMap((swatch) => [swatch.light, swatch.dark]);
    expect(new Set(colours).size).toBe(18);
    for (const colour of colours) {
      expect(colour).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
