// « Reprendre à N % » comes and goes over the fiche (fluid-changes).
import { act, render, screen } from '@testing-library/react-native';

import { resetReducedMotion } from '@/testing/motion';
import { tellSetting } from '@/testing/settings';
import { movements } from '@/ui/motion/movements';

import { FicheFooter } from './FicheFooter';

// Whether its screen is the one in front: it has no navigator here.
jest.mock('@/features/navigation/useSeen', () => ({ useSeen: () => true }));

const hidden = { includeHiddenElements: true };
const ignore = () => undefined;
const offer = { percent: 40, onResume: ignore, onDismiss: ignore };
const footer = (there: boolean) => (
  <FicheFooter offer={there ? offer : null} button={null} over={0} />
);
const drawn = () => screen.queryByTestId('fiche-offer', hidden);

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});
afterEach(() => jest.useRealTimers());

test('taken away, it is deaf and unread at once, and goes', async () => {
  const { rerender } = await render(footer(true));
  expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toBeOnTheScreen();

  await rerender(footer(false));
  expect(screen.queryByRole('button', { name: 'Reprendre à 40 %' })).toBeNull();
  expect(drawn()!.props.pointerEvents).toBe('none');
  await act(async () => jest.advanceTimersByTime(movements.enter.duration));
  expect(drawn()).toBeNull();
});

test('at once with reduced motion', async () => {
  const { rerender } = await render(footer(true));
  await act(async () => tellSetting('reduceMotionChanged', true));
  await rerender(footer(false));
  expect(drawn()).toBeNull();
});
