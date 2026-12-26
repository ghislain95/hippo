// A button of a floating bar (floating-bars, glass-bars design D2, D3).
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';

import { holdPress, liftPress, wait } from '@/testing/press';
import { contrast } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';
import tokens from '@/ui/theme/tokens.json';

import { BarButton } from './BarButton';

const { spacing } = tokens;
const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));
const reduceMotion = (reduced: boolean) =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);

beforeEach(async () => {
  jest.useFakeTimers();
  reduceMotion(false);
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale(window.fontScale);
  jest.useRealTimers();
});

const button = () => screen.getByRole('button', { name: 'Corriger' });
const styleOf = (node: ReturnType<typeof button>) =>
  StyleSheet.flatten(node.props.style) as Record<string, unknown>;

async function show(kind: 'glass' | 'ink' = 'glass', onPress = jest.fn()) {
  await render(<BarButton kind={kind} icon="pencil" label="Corriger" onPress={onPress} />);
  // The setting of iOS is read.
  await act(async () => undefined);
  return onPress;
}

describe('A floating control answers the finger', () => {
  test('it shrinks under it, its text whole', async () => {
    await show();

    await holdPress(button());

    expect(styleOf(button()).transform).toEqual([{ scale: 0.97 }]);
    expect(styleOf(screen.getByTestId('bar-control-content')).opacity).toBe(1);
  });

  test.each(['glass', 'ink'] as const)('A press is seen with reduced motion (%s)', async (kind) => {
    reduceMotion(true);
    const onPress = await show(kind);
    const seen = () => styleOf(screen.getByTestId('bar-control-content')).opacity;
    expect(seen()).toBe(1);

    await holdPress(button());
    // What is drawn on the button, its icon and its text, and never the glass, which would go.
    expect(seen()).toBe(0.6);
    expect(screen.getByTestId('bar-control-content')).toHaveTextContent('Corriger');
    expect(styleOf(button()).transform).toBeUndefined();
    expect(styleOf(button()).opacity).toBeUndefined();

    await liftPress(button());
    await wait(200);
    expect(seen()).toBe(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

test('it is higher than a target, and grows with the text', async () => {
  await show();
  expect(styleOf(button()).minHeight).toBe(52);
  expect(Number(styleOf(button()).minHeight)).toBeGreaterThan(themeFor('light').sizes.target);

  await setFontScale(1.353);
  expect(Number(styleOf(button()).minHeight)).toBeGreaterThan(52);
});

test('its icon is as thick as its text', async () => {
  await show();

  const icon = screen.getByTestId('bar-control-content', { includeHiddenElements: true });
  const [symbol] = icon.queryAll((node) => node.props.name === 'pencil');
  expect(symbol?.props.weight).toBe('semibold');
  expect(styleOf(screen.getByText('Corriger')).fontWeight).toBe('600');
});

test('two buttons side by side have the width of their text, or the same one', async () => {
  const basis = () => screen.getAllByRole('button').map((node) => styleOf(node).flexBasis);
  const two = (even: boolean) =>
    ['Corriger', 'Bien rangé'].map((label) => (
      <BarButton
        key={label}
        kind="glass"
        icon="pencil"
        label={label}
        even={even}
        onPress={jest.fn()}
      />
    ));
  await render(<>{two(false)}</>);
  expect(basis()).toEqual([undefined, undefined]);
  await screen.rerender(<>{two(true)}</>);
  expect(basis()).toEqual([0, 0]);
});

test('one that is alone keeps a text on two lines clear of its rounded ends', async () => {
  const side = () => styleOf(screen.getByTestId('bar-control-content')).paddingHorizontal;
  const one = (alone: boolean) => (
    <BarButton kind="ink" icon="checkmark" label="Ranger" alone={alone} onPress={jest.fn()} />
  );
  await render(one(true));
  expect(side()).toBe(spacing.lg);

  // Beside another one, its text needs the room.
  await screen.rerender(one(false));
  expect(side()).toBe(spacing.sm);
});

test.each(['glass', 'ink'] as const)('one that is disabled is muted (%s)', async (kind) => {
  const onPress = jest.fn();
  await render(<BarButton kind={kind} icon="pencil" label="Corriger" disabled onPress={onPress} />);
  const { colors } = themeFor('light');

  expect(button()).toBeDisabled();
  expect(styleOf(screen.getByText('Corriger')).color).toBe(colors.textMuted);
  if (kind === 'ink') {
    expect(styleOf(screen.getByTestId('bar-control-ink')).backgroundColor).toBe(colors.surface);
  }
  // Never by an opacity, which would take the glass away.
  expect(styleOf(button()).opacity).toBeUndefined();
  await holdPress(button());
  await liftPress(button());
  expect(onPress).not.toHaveBeenCalled();
});

test('the main action is filled with ink, its text and its icon read on it', async () => {
  await show('ink');
  const { colors, onAction } = themeFor('light');

  expect(screen.queryByTestId('glass')).toBeNull();
  expect(styleOf(screen.getByTestId('bar-control-ink')).backgroundColor).toBe(colors.action);
  expect(styleOf(screen.getByText('Corriger')).color).toBe(onAction);
  for (const scheme of ['light', 'dark'] as const) {
    const theme = themeFor(scheme);
    expect(contrast(theme.onAction, theme.colors.action)).toBeGreaterThanOrEqual(4.5);
  }
});
