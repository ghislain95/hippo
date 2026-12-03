import { categoryColour, tint } from '@/ui/colour';

import tokens from './theme/tokens.json';

describe('A category colour is checked before it is drawn', () => {
  test.each(['#3A5BC7', '#c2571a'])('%s is a colour', (colour) => {
    expect(categoryColour(colour, '#000000')).toBe(colour);
  });

  test.each(['', 'red', '#FFF', '#3A5BC7FF', 'rgb(1,2,3)', '#3A5BCG', null, undefined])(
    '%p falls back',
    (colour) => {
      expect(categoryColour(colour, '#000000')).toBe('#000000');
    },
  );
});

/** The WCAG contrast of two colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, blue = 0] = [1, 3, 5].map((start) => {
      const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  };
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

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
