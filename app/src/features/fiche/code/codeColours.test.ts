// The colours of code (fiche-templates design D8): each reads on the block's surface.
import { contrast } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';

import { CODE_ROLES, codeColours } from './codeColours';

describe('The colours of code read on the surface of their theme (design D8)', () => {
  const cases = (['light', 'dark'] as const).flatMap((scheme) =>
    CODE_ROLES.map((role): ['light' | 'dark', (typeof CODE_ROLES)[number]] => [scheme, role]),
  );

  test.each(cases)('%s %s reads at 4.5:1 at least', (scheme, role) => {
    const surface = themeFor(scheme).colors.surface;

    expect(contrast(codeColours[scheme][role].color, surface)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(['light', 'dark'] as const)(
    '%s: each role has its own colour, not the text one',
    (scheme) => {
      const colours = CODE_ROLES.map((role) => codeColours[scheme][role].color);

      expect(new Set(colours).size).toBe(CODE_ROLES.length);
      expect(colours).not.toContain(themeFor(scheme).colors.text);
    },
  );

  test.each(['light', 'dark'] as const)('%s: keywords alone are semibold', (scheme) => {
    for (const role of CODE_ROLES) {
      expect(codeColours[scheme][role].fontWeight).toBe(role === 'keyword' ? '600' : undefined);
    }
  });
});
