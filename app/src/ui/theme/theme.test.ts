import { contrast } from '@/ui/colour';

import { navigationThemeFor, themeFor } from './theme';
import tokens from './tokens.json';

const SCHEMES = ['light', 'dark'] as const;

describe('The colours of the theme are readable', () => {
  test('Every text colour is readable on every surface', () => {
    for (const scheme of SCHEMES) {
      const { background, surface, soft, ...colours } = tokens.colors[scheme];
      const { text, textMuted, accent, success, warning, danger, signal } = colours;
      for (const under of [background, surface, soft]) {
        for (const colour of [text, textMuted, accent, success, warning, danger]) {
          expect(contrast(colour, under)).toBeGreaterThanOrEqual(4.5);
        }
        // A mark, never a text.
        expect(contrast(signal, under)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  test('What is written on a filled control is readable', () => {
    for (const scheme of SCHEMES) {
      const { colors, onAccent, onAction } = themeFor(scheme);
      expect(contrast(onAction, colors.action)).toBeGreaterThanOrEqual(4.5);
      // A selected control, then the other backgrounds of a swiped row.
      for (const fill of [colors.accent, colors.success, colors.warning, colors.textMuted]) {
        expect(contrast(onAccent, fill)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe('navigationThemeFor', () => {
  test.each(['light', 'dark'] as const)(
    'the navigation bar and the screen background take the %s tokens',
    (scheme) => {
      const colors = tokens.colors[scheme];
      const navigation = navigationThemeFor(themeFor(scheme));

      expect(navigation.dark).toBe(scheme === 'dark');
      expect(navigation.colors).toMatchObject({
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        primary: colors.accent,
        border: colors.border,
      });
    },
  );
});
