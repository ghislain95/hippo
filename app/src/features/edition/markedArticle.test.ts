// The tint of an article marked in the list of an event: its texts keep their contrast on it, in both
// themes. The card of a disagreement: `followed.test.tsx`.
import { contrast, tint } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

describe('Each sentence names its first medium and opens its media', () => {
  test.each(['light', 'dark'] as const)(
    'the texts of an article marked read at 4.5:1 on its tint, %s',
    (scheme) => {
      const { accent, surface, text, textMuted } = tokens.colors[scheme];
      const marked = tint(accent, surface);

      for (const colour of [accent, text, textMuted]) {
        expect(contrast(colour, marked)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});
