// What changes in a recipe is seen to change (fluid-changes): a tick, a quantity, the way back.
import { act, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { resetReducedMotion } from '@/testing/motion';
import { movements } from '@/ui/motion/movements';

import { Ingredients } from './Ingredients';
import { PortionsControl } from './PortionsControl';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const ignore = () => undefined;
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const leaving = () => screen.queryAllByTestId('turned-leaves', hidden);

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});
afterEach(() => jest.useRealTimers());

const FLOUR = { quantity: '200 g', name: 'farine', note: null, group: null };
const list = (ticked: number[], factor = 1) => (
  <Ingredients
    ingredients={[FLOUR, { ...FLOUR, name: 'sucre' }] as never}
    factor={factor}
    ticked={new Set(ticked)}
    onToggle={ignore}
  />
);

test('the words of an ingredient turn to struck ones; the others do not move', async () => {
  const { rerender } = await render(list([]));
  expect(leaving()).toEqual([]);

  await rerender(list([0]));
  expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
  expect(StyleSheet.flatten(screen.getByText(/farine/).props.style)).toMatchObject({
    textDecorationLine: 'line-through',
  });
  expect(leaving()).toHaveLength(1);
  await pass(movements.turn.duration);
  await pass(50);
  expect(leaving()).toEqual([]);
});

test('a quantity that is recalculated turns to the new one, the only one read', async () => {
  const { rerender } = await render(list([]));
  await rerender(list([], 2));
  expect(screen.getAllByText(/400/)).not.toEqual([]);
  expect(screen.queryByText(/200/)).toBeNull();
  expect(leaving()).toHaveLength(2);
});

const portions = (chosen: number) => (
  <PortionsControl
    portions={{ written: '4 personnes', servings: { count: 4, unit: 'personnes' }, chosen }}
    onChange={ignore}
  />
);

test('the way back to the portions of the recipe unfolds, then folds, unread at once', async () => {
  const { rerender } = await render(portions(4));
  const back = () => screen.queryByRole('button', { name: /Revenir à 4/ });
  expect(back()).toBeNull();

  await rerender(portions(6));
  expect(back()).toBeOnTheScreen();
  expect(screen.getByRole('adjustable').props.accessibilityValue.text).toMatch(/^6/);
  await pass(movements.unfold.duration + 50);

  await rerender(portions(4));
  expect(back()).toBeNull();
  expect(screen.getByTestId('fold', hidden)).toBeOnTheScreen();
  await pass(movements.fold.duration);
  await pass(50);
  expect(screen.queryByTestId('fold', hidden)).toBeNull();
});
