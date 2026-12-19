// The box of the disagreements of a next step (news-follow design D14): its texts keep their
// contrast on its tint, in both themes.
import { contrast, tint } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

describe('The screen of a next step shows what the media disagree on and what came before', () => {
  test.each(['light', 'dark'] as const)(
    'the title, the sentences and the media read at 4.5:1 on the box, %s',
    (scheme) => {
      const { warning, surface, text, accent } = tokens.colors[scheme];
      const box = tint(warning, surface);

      for (const colour of [warning, text, accent]) {
        expect(contrast(colour, box)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});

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
