import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { blend } from '@/testing/blend';
import { holdPress, liftPress, wait } from '@/testing/press';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryFill, contrast } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import { CategoryTile } from './CategoryTile';

const hidden = { includeHiddenElements: true };

type Props = Partial<Parameters<typeof CategoryTile>[0]>;

afterEach(() => jest.useRealTimers());

const draw = (props: Props = {}) =>
  render(
    <CategoryTile
      category={{ id: 3, display_icon: 'folder', display_color: '#BC5805' }}
      name="Cuisine"
      count={13}
      reducedMotion={false}
      wide={false}
      label="Cuisine, 13 éléments"
      actions={[]}
      onPress={() => undefined}
      {...props}
    />,
  );

const tile = () => screen.getByRole('button');
const styleOf = (node: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(node.props.style as object) as Record<string, unknown>;
const texts = () => tile().queryAll((node) => node.type === 'Text');

describe('The roots are tiles in their colour', () => {
  test('What is written on a tile is readable over its curves', async () => {
    // The palette, then colours outside it, among them the darkest and the lightest ones.
    const outside = ['#3A5BC7', '#C2571A', '#000000', '#FFFFFF', '#FFFF00'];
    for (const colour of [...CATEGORY_PALETTE.map(({ stored }) => stored), ...outside]) {
      await draw({
        category: { id: 3, display_icon: 'folder', display_color: colour },
        expanded: false,
      });
      const fill = String(styleOf(tile()).backgroundColor);
      expect(fill).toBe(categoryFill(colour).fill);
      const curves = styleOf(screen.getByTestId('ink-pattern-image', hidden));
      const curve = blend(String(curves.tintColor), fill, Number(curves.opacity));

      // Its name and its number, whose digits are texts too.
      const written = [...new Set(texts().map((text) => String(styleOf(text).color)))];
      expect(written).toHaveLength(1);
      const symbols = tile().queryAll((node) => /SymbolModule/.test(node.type));
      // The icon and the arrow, in the same colour as the texts.
      expect(symbols.map((symbol) => symbol.props.tintColor)).toEqual([written[0], written[0]]);
      for (const under of [fill, curve]) {
        for (const over of written) {
          expect(contrast(over, under)).toBeGreaterThanOrEqual(4.5);
        }
      }
      await screen.unmount();
    }
  });

  test('its badge is on its own surface, as everywhere', async () => {
    await draw({ badge: '2 proposées' });

    const badge = screen.getByText('2 proposées');
    expect(styleOf(badge).color).toBe(tokens.colors.light.warning);
    expect(contrast(tokens.colors.light.warning, tokens.colors.light.surface)).toBeGreaterThan(4.5);
    // Beside the icon, or under it when both do not fit.
    const top = tile().queryAll((node) => node.props.testID === 'tile-top');
    expect(top.map((node) => styleOf(node).flexWrap)).toEqual(['wrap']);
  });

  test('a badge that comes or goes leaves the tile its height', async () => {
    const roomOf = () => {
      const [top] = tile().queryAll((node) => node.props.testID === 'tile-top');
      return styleOf(top!).minHeight;
    };
    await draw();
    const without = roomOf();
    await screen.unmount();
    await draw({ badge: '2 proposées' });

    expect(roomOf()).toBe(without);
    // The line of its text, its padding and its border, at the text size of the phone.
    const line = 1.2 * tokens.textSizes.caption;
    expect(Number(without)).toBeGreaterThanOrEqual(line + 2 * tokens.spacing.xxs + 2);
  });

  test.each([
    [false, tokens.sizes.categoryTile],
    [true, tokens.sizes.categoryTileWide],
  ])('alone on its line (%s), it is at least %i points high', async (wide, height) => {
    await draw({ wide });

    expect(styleOf(tile()).minHeight).toBe(height);
  });

  test.each([false, true])(
    'under the finger a tile is paler, the only answer with reduced motion (%s)',
    async (reduced) => {
      jest.useFakeTimers();
      jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
      await draw();
      const looks = () => {
        const { opacity, transform } = styleOf(tile());
        return { opacity, transform };
      };
      const atRest = { opacity: 1, transform: reduced ? undefined : [{ scale: 1 }] };
      expect(looks()).toEqual(atRest);

      await holdPress(tile());
      expect(looks()).toEqual({ opacity: 0.8, transform: reduced ? undefined : [{ scale: 0.97 }] });

      await liftPress(tile());
      await wait(200);
      expect(looks()).toEqual(atRest);
    },
  );

  test('a category that does not unfold has no arrow', async () => {
    await draw();
    expect(screen.queryByTestId('arrow', hidden)).toBeNull();
    await screen.unmount();

    await draw({ expanded: true });
    expect(screen.getByTestId('arrow', hidden)).toBeTruthy();
    expect(tile().props.accessibilityState).toEqual({ expanded: true });
  });
});
