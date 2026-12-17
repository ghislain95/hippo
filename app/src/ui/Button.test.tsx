import { act, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { Button } from './Button';
import { themeFor } from './theme/theme';

const { spacing } = themeFor('light');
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
