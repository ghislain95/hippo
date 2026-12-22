// The only source of reduced motion in the app (motion-foundation design D6).
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { useReducedMotion } from './useReducedMotion';

function Says() {
  return <Text>{useReducedMotion() ? 'réduit' : 'entier'}</Text>;
}

/** What iOS sends when the setting changes. */
let tell: (reduced: boolean) => void = () => undefined;
const removed = jest.fn();

beforeEach(() => {
  removed.mockClear();
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockReset().mockResolvedValue(false);
  jest
    .mocked(AccessibilityInfo.addEventListener)
    .mockReset()
    .mockImplementation(((_event: string, listener: typeof tell) => {
      tell = listener;
      return { remove: removed };
    }) as never);
});

afterEach(() => jest.restoreAllMocks());

test('until iOS answers, the setting read at launch counts', async () => {
  jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
  let answer: (reduced: boolean) => void = () => undefined;
  jest
    .mocked(AccessibilityInfo.isReduceMotionEnabled)
    .mockReturnValue(new Promise((resolve) => (answer = resolve)));

  await render(<Says />);
  expect(screen.getByText('réduit')).toBeOnTheScreen();

  await act(async () => answer(false));
  expect(screen.getByText('entier')).toBeOnTheScreen();
});

test('iOS is asked once for every control, and no longer listened to without any', async () => {
  const view = await render(
    <>
      <Says />
      <Says />
      <Says />
    </>,
  );
  expect(AccessibilityInfo.isReduceMotionEnabled).toHaveBeenCalledTimes(1);
  expect(AccessibilityInfo.addEventListener).toHaveBeenCalledTimes(1);

  await act(async () => tell(true));
  expect(screen.getAllByText('réduit')).toHaveLength(3);

  await view.unmount();
  expect(removed).toHaveBeenCalledTimes(1);
});

test('a change wins over the answer still awaited', async () => {
  let answer: (reduced: boolean) => void = () => undefined;
  jest
    .mocked(AccessibilityInfo.isReduceMotionEnabled)
    .mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render(<Says />);

  await act(async () => tell(true));
  await act(async () => answer(false));

  expect(screen.getByText('réduit')).toBeOnTheScreen();
});
