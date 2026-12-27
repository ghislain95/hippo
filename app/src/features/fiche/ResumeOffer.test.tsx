import { render, screen } from '@testing-library/react-native';

import { themeFor } from '@/ui/theme/theme';

import { ResumeOffer } from './ResumeOffer';

// At the largest text size, on the simulator, the text touched the top and the bottom of its pill.
test('« Reprendre à N % » keeps room above and under its text, whatever its size', async () => {
  await render(<ResumeOffer percent={40} onResume={() => undefined} onDismiss={() => undefined} />);

  const { sizes, spacing } = themeFor('light');
  expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toHaveStyle({
    minHeight: sizes.target,
    paddingVertical: spacing.sm,
  });
});
