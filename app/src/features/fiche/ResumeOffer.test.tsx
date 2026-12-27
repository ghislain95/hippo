import { act, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { themeFor } from '@/ui/theme/theme';

import { ResumeOffer } from './ResumeOffer';

const { sizes, spacing } = themeFor('light');
const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

afterEach(() => setFontScale(window.fontScale));

// At the largest text size, on the simulator, the text touched the top and the bottom of its pill.
test('« Reprendre à N % » keeps room above and under its text, whatever its size', async () => {
  await render(<ResumeOffer percent={40} onResume={() => undefined} onDismiss={() => undefined} />);

  expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toHaveStyle({
    minHeight: sizes.target,
    paddingVertical: spacing.sm,
  });
});

// At the accessibility text sizes the cross is as wide as its target, and touched the edge.
test.each([
  ['the largest standard text size', 1.353, undefined],
  ['the first accessibility one', 1.786, spacing.sm],
  ['the largest accessibility one', 3.571, spacing.sm],
])('Its cross keeps off the edge, at %s', async (_size, scale, right) => {
  await render(<ResumeOffer percent={40} onResume={() => undefined} onDismiss={() => undefined} />);
  await setFontScale(scale);

  expect(screen.getByTestId('fiche-resume')).toHaveStyle({ paddingRight: right });
});
