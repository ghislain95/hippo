// The glass of iOS and what stands for it (floating-bars, glass-bars design D2). jest-expo has it: the
// other tests are on glass, and the plain surface is proven here.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, useColorScheme } from 'react-native';

import { contrast } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';

import { BarButton } from './BarButton';

/** Half the height of a control, at the text size jest starts at. */
const PILL = 36;

let mockThere = true;
jest.mock('expo-glass-effect', () => ({
  ...jest.requireActual<typeof import('expo-glass-effect')>('expo-glass-effect'),
  isGlassEffectAPIAvailable: () => mockThere,
}));

beforeEach(() => {
  mockThere = true;
  jest.mocked(useColorScheme).mockReturnValue('light');
});

const correct = <BarButton kind="glass" icon="pencil" label="Corriger" onPress={() => undefined} />;
const ground = () => screen.getByTestId('glass');
const styleOf = (node: ReturnType<typeof ground>) => StyleSheet.flatten(node.props.style);

describe('A floating control is in the glass of iOS, or on a plain surface', () => {
  test.each(['light', 'dark'] as const)('the glass follows the theme: %s', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await render(correct);

    expect(ground().type).toMatch(/GlassEffect/);
    expect(ground()).toHaveProp('colorScheme', scheme);
    // The control on it answers the finger, by one movement: iOS adds none of its own.
    expect(ground().props.isInteractive).not.toBe(true);
    // Nothing of its own under the glass: it would be seen through it.
    expect(styleOf(ground())).toMatchObject({ borderRadius: PILL });
    expect(styleOf(ground()).backgroundColor).toBeUndefined();
  });

  test.each(['light', 'dark'] as const)('A plain surface without the glass: %s', async (scheme) => {
    mockThere = false;
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    const { colors } = themeFor(scheme);
    await render(correct);

    expect(ground().type).toBe('View');
    expect(styleOf(ground())).toMatchObject({
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: StyleSheet.hairlineWidth,
      borderRadius: PILL,
    });
    const { color } = StyleSheet.flatten(screen.getByText('Corriger').props.style);
    expect(contrast(String(color), colors.surface)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(['glass', 'ink'] as const)(
    'Over dark water it is dark in the light theme: %s',
    async (kind) => {
      const { colors, onAction } = themeFor('dark');
      const button = (disabled: boolean) => (
        <BarButton
          kind={kind}
          ground="dark"
          icon="arrow.up"
          label="Remonter"
          accessibilityLabel="Remonter à la surface"
          disabled={disabled}
          onPress={() => undefined}
        />
      );
      const colour = () => StyleSheet.flatten(screen.getByText('Remonter').props.style).color;
      await render(button(false));
      expect(screen.getByRole('button', { name: 'Remonter à la surface' })).toBeVisible();
      expect(colour()).toBe(kind === 'ink' ? onAction : colors.text);
      if (kind === 'glass') {
        expect(ground()).toHaveProp('colorScheme', 'dark');
      } else {
        const { backgroundColor } = styleOf(screen.getByTestId('bar-control-ink'));
        expect(backgroundColor).toBe(colors.action);
      }
      await screen.rerender(button(true));
      expect(colour()).toBe(colors.textMuted);
    },
  );
});
