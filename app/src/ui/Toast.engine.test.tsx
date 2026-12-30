// How a message comes and leaves, with the real engine (fluid-changes design D5).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import type { FakeView } from '@/testing/press';

import { movements } from './motion/movements';
import { ToastProvider, useToast, type Toast } from './Toast';

jest.unmock('react-native-reanimated');

const HEIGHT = 48;
let show: (toast: Toast) => void = () => undefined;
function Takes() {
  const given = useToast();
  useEffect(() => {
    show = given;
  }, [given]);
  return null;
}

beforeEach(async () => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue({ x: 0, y: 0, width: 300, height: HEIGHT } as never);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const start = async () => {
  await render(
    <ToastProvider>
      <Takes />
    </ToastProvider>,
  );
  await act(async () => undefined);
};
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const says = (toast: Toast) => act(async () => show(toast));
const hidden = { includeHiddenElements: true };
const down = () =>
  Number(drawnStyle(screen.getByTestId('toast-message', hidden)).transform?.[0]?.translateY);
const gone = () => screen.queryByTestId('toast', hidden) === null;

test('it comes up from under the edge of the screen, and stays at its place', async () => {
  await start();
  await says({ text: 'Lu.' });
  expect(down()).toBeGreaterThan(HEIGHT);
  expect(screen.getByText('Lu.')).toBeOnTheScreen();

  await pass(movements.enter.duration + 50);
  expect(down()).toBe(0);
});

test('A message goes down once its time is over', async () => {
  await start();
  await says({ text: 'Lu.' });
  await pass(5_000);
  await pass(100);

  expect(screen.queryByText('Lu.')).toBeNull();
  expect(down()).toBeGreaterThan(0);
  expect(drawnStyle(screen.getByTestId('toast-message', hidden)).opacity).toBeUndefined();
  await pass(movements.leave.duration + 50);
  expect(gone()).toBe(true);
});

test('« Annuler » acts once: it is dead from the moment the message leaves', async () => {
  const undo = jest.fn();
  await start();
  await says({ text: 'Lu.', undo });
  await pass(movements.enter.duration);
  const button = screen.getByRole('button', { name: 'Annuler' });
  await fireEvent.press(button);
  expect(undo).toHaveBeenCalledTimes(1);

  expect(gone()).toBe(false);
  expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
  // A finger that was already on it.
  await act(async () => {
    (button.props.onClick as (event: object) => void)({ stopPropagation: () => undefined });
  });
  expect(undo).toHaveBeenCalledTimes(1);
});

test('Another message takes its place', async () => {
  await start();
  await says({ text: 'Lu.' });
  await pass(5_000);
  await pass(100);
  await says({ text: 'Suivi.' });

  expect(screen.getByText('Suivi.')).toBeOnTheScreen();
  expect(screen.queryByText('Lu.', hidden)).toBeNull();
  expect(down()).toBe(0);
  await pass(4_900);
  expect(screen.getByText('Suivi.')).toBeOnTheScreen();
  expect(down()).toBe(0);
  await pass(200);
  await pass(movements.leave.duration + 50);
  expect(gone()).toBe(true);
});

test('with reduced motion, it is there, then gone, at once', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await start();
  await says({ text: 'Lu.' });
  await pass(0);
  expect(down()).toBe(0);
  await pass(5_000);
  expect(gone()).toBe(true);
});
