import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { symbolsOf } from './__fixtures__/state';
import { Button } from './Button';
import { themeFor } from './theme/theme';

const { sizes, spacing } = themeFor('light');
const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

afterEach(() => setFontScale(window.fontScale));

// « transcription » was cut before its last letter at the largest size, on the simulator.
test.each([
  ['the standard text size', 1, spacing.lg],
  ['the largest text size', 3.1, spacing.sm],
])('a button leaves its text the room of a long word, at %s', async (_name, fontScale, padding) => {
  await setFontScale(fontScale);
  await render(<Button label="Lire la transcription" onPress={() => undefined} />);

  expect(screen.getByRole('button')).toHaveStyle({ paddingHorizontal: padding });
});

test.each(['grow', 'equal'] as const)(
  'an icon in place of its text, in a row: %s',
  async (fill) => {
    await render(
      <Button label="Précédente" iconAlone="chevron.left" fill={fill} onPress={() => undefined} />,
    );

    const button = screen.getByRole('button', { name: 'Précédente' });
    expect(screen.queryByText('Précédente')).toBeNull();
    expect(symbolsOf(button)).toEqual(['chevron.left']);
    // The room left in the row is for the button that has a word.
    const { flexGrow, flexBasis, minWidth, minHeight } = StyleSheet.flatten(button.props.style);
    expect([flexGrow, flexBasis]).toEqual([undefined, undefined]);
    expect([minWidth, minHeight]).toEqual([sizes.target, sizes.target]);
  },
);

test('busy, a wait takes the place of its text, which keeps its room and its name', async () => {
  const onPress = jest.fn();
  const button = (busy: boolean) => <Button label="Enregistrer" busy={busy} onPress={onPress} />;
  await render(button(false));
  await screen.rerender(button(true));

  const shown = screen.getByRole('button', { name: 'Enregistrer' });
  expect(shown).toBeBusy();
  expect(shown).toBeDisabled();
  expect(screen.getByText('Enregistrer')).not.toBeVisible();
  expect(within(shown).getByTestId('wait-wave', { includeHiddenElements: true })).toBeOnTheScreen();
  await fireEvent.press(shown);
  expect(onPress).not.toHaveBeenCalled();

  await screen.rerender(button(false));
  expect(screen.getByText('Enregistrer')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Enregistrer' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});
