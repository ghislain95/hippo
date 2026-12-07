import { categoryColour, contrast, tint } from '@/ui/colour';

import tokens from './theme/tokens.json';

const DARK_SURFACE = tokens.colors.dark.surface;

describe('A category colour is checked before it is drawn', () => {
  test.each(['#3A5BC7', '#c2571a'])('%s is a colour', (colour) => {
    expect(categoryColour(colour, 'light', '#000000')).toBe(colour);
  });

  test.each(['', 'red', '#FFF', '#3A5BC7FF', 'rgb(1,2,3)', '#3A5BCG', null, undefined])(
    '%p falls back, in both themes',
    (colour) => {
      expect(categoryColour(colour, 'light', '#000000')).toBe('#000000');
      expect(categoryColour(colour, 'dark', '#8FA8FF')).toBe('#8FA8FF');
    },
  );
});

describe('A category colour is drawn in the shade of the theme', () => {
  test.each([
    ['#3F71D3', '#7BA7F8'],
    ['#895FC9', '#B797EF'],
    ['#088187', '#0DB9C0'],
    ['#667789', '#9AA8B8'],
    ['#946F04', '#CCA13A'],
    ['#BC5805', '#EA915D'],
    ['#32851B', '#76B668'],
    ['#AD52A7', '#D98DD2'],
    ['#C64955', '#F1888D'],
    ['#bc5805', '#EA915D'],
  ])('%s is drawn %s in the dark theme and kept in the light one', (light, dark) => {
    expect(categoryColour(light, 'dark', '#000000')).toBe(dark);
    expect(categoryColour(light, 'light', '#000000')).toBe(light);
  });

  test.each([
    ['#3A5BC7', '#6B84D5'],
    ['#000000', '#8C8C8C'],
    ['#1C1C1E', '#8E8E8F'],
    ['#b3366b', '#C66890'],
  ])('%s, outside the palette, is lightened to %s in the dark theme', (colour, lightened) => {
    expect(categoryColour(colour, 'dark', '#8FA8FF')).toBe(lightened);
    expect(contrast(lightened, DARK_SURFACE)).toBeGreaterThanOrEqual(4.5);
  });

  test('A colour already readable in the dark theme is kept', () => {
    expect(categoryColour('#FFFF00', 'dark', '#8FA8FF')).toBe('#FFFF00');
  });

  test('any colour outside the palette reaches 4.5:1 on the dark surface', () => {
    const steps = ['00', '40', '80', 'C0', 'FF'];
    for (const r of steps) {
      for (const g of steps) {
        for (const b of steps) {
          const drawn = categoryColour(`#${r}${g}${b}`, 'dark', '#8FA8FF');
          expect(contrast(drawn, DARK_SURFACE)).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

describe('A tint keeps its texts readable', () => {
  test('a tint never goes beyond its limit', () => {
    expect(tint('#000000', '#FFFFFF', 1)).toBe(tint('#000000', '#FFFFFF'));
    expect(tint('#3A5BC7', '#FFFFFF', 0)).toBe('#FFFFFF');
  });

  test.each(['light', 'dark'] as const)('any colour, in %s', (scheme) => {
    const { surface, textMuted, accent, text } = tokens.colors[scheme];
    const steps = ['00', '40', '80', 'C0', 'FF'];
    for (const r of steps) {
      for (const g of steps) {
        for (const b of steps) {
          const tinted = tint(`#${r}${g}${b}`, surface);
          for (const colour of [textMuted, accent, text]) {
            expect(contrast(colour, tinted)).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    }
  });

  test.each(['light', 'dark'] as const)('the badges on the surface, in %s', (scheme) => {
    const { surface, warning, danger, textMuted } = tokens.colors[scheme];
    for (const colour of [warning, danger, textMuted]) {
      expect(contrast(colour, surface)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
