// What changes look in its place, with the real engine (fluid-changes design D4).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';

import { movements } from './movements';
import { Turned } from './Turned';

jest.unmock('react-native-reanimated');

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});
afterEach(() => jest.useRealTimers());

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const hidden = { includeHiddenElements: true };
const show = (word: string, solid = false) => (
  <Turned face={word} solid={solid}>
    <Text>{word}</Text>
  </Turned>
);
const opacityOf = (id: string) => drawnStyle(screen.getByTestId(id, hidden)).opacity;
const leaving = () => screen.queryByTestId('turned-leaves', hidden);

test('drawn for the first time, it is simply there', async () => {
  await render(show('Garder'));

  expect(opacityOf('turned')).toBe(1);
  expect(leaving()).toBeNull();
});

test('the look before fades out while the new one fades in, the only one read', async () => {
  const { rerender } = await render(show('Garder'));
  await rerender(show('Gardé'));

  expect(screen.getByText('Gardé')).toBeOnTheScreen();
  expect(screen.queryByText('Garder')).toBeNull();
  expect(screen.getByText('Garder', hidden)).toBeOnTheScreen();
  expect(leaving()!.props.pointerEvents).toBe('none');
  await pass(50);
  expect(opacityOf('turned')).toBeGreaterThan(0);
  expect(opacityOf('turned')).toBeLessThan(1);
  expect(opacityOf('turned')! + opacityOf('turned-leaves')!).toBeCloseTo(1, 1);

  await pass(movements.turn.duration);
  await pass(50);
  expect(opacityOf('turned')).toBe(1);
  expect(leaving()).toBeNull();
});

test('on a surface, the new look is whole under the one that leaves', async () => {
  const { rerender } = await render(show('Garder', true));
  await rerender(show('Gardé', true));
  await pass(50);

  expect(opacityOf('turned')).toBe(1);
  expect(opacityOf('turned-leaves')).toBeLessThan(1);
});

test('the one that leaves keeps the size it had', async () => {
  const { rerender } = await render(show('Garder'));
  await fireEvent(screen.getByTestId('turned'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 90, height: 20 } },
  });
  await rerender(show('Gardé'));

  expect(StyleSheet.flatten(leaving()!.props.style)).toMatchObject({
    position: 'absolute',
    width: 90,
    height: 20,
  });
});

test('with reduced motion, the new look is there at once', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const { rerender } = await render(show('Garder'));
  await act(async () => undefined);
  await rerender(show('Gardé'));

  expect(opacityOf('turned')).toBe(1);
  expect(leaving()).toBeNull();
});
