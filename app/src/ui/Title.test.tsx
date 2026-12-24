import { act, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { styleOf } from '@/testing/renderApp';

import { themeFor } from './theme/theme';
import { Title } from './Title';

const { fonts, titleSizes, colors } = themeFor('light');
const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

afterEach(() => setFontScale(window.fontScale));

const drawn = () => styleOf(screen.getByText('Été à Évian'));

describe('Titles are in the title font', () => {
  test('A title without its font is still a bold title', async () => {
    for (const size of ['heading', 'subheading', 'body'] as const) {
      await render(<Title size={size}>Été à Évian</Title>);

      // The family missing, iOS writes in its own font at this weight (RCTFontUtils.mm).
      expect(drawn()).toMatchObject({
        fontFamily: fonts.title,
        fontWeight: '700',
        fontSize: titleSizes[size],
        color: colors.text,
      });
    }
  });

  // The baseline of a line shorter than the font is 0.31 of the size above its bottom, and É is
  // 0.95 high: 0.11 of it is above the line.
  test.each([1, 1.353, 3.571])(
    'the accent of a capital has its room above the first line, at %s',
    async (scale) => {
      await setFontScale(scale);
      await render(<Title size="heading">Été à Évian</Title>);

      const { fontSize, lineHeight, paddingTop, marginTop } = drawn() as Record<string, number>;
      const size = fontSize! * scale;
      // iOS multiplies a line height by the text size itself, not a padding.
      expect(paddingTop! + lineHeight! * scale).toBeGreaterThanOrEqual((0.95 + 0.31) * size - 1e-6);
      // Taken back: the title stands where it would without it.
      expect(marginTop).toBe(-paddingTop!);
    },
  );
});
