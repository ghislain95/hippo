// A tick that is drawn, with the real engine (fluid-changes design D4).
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';

import { CheckCircle } from './CheckCircle';
import { ChoiceRow } from './ChoiceRow';
import { movements } from './motion/movements';
import tokens from './theme/tokens.json';

jest.unmock('react-native-reanimated');

const { accent, textMuted } = tokens.colors.light;

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});
afterEach(() => jest.useRealTimers());

type View = ReturnType<typeof screen.getByTestId>;
const styleOf = (view: View) => StyleSheet.flatten(view.props.style) as Record<string, unknown>;
const symbolsOf = (view: View) =>
  view.queryAll(({ type }) => /SymbolModule/.test(type)).map(({ props }) => String(props.name));
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const over = async () => {
  await pass(movements.trace.duration);
  await pass(50);
};
const circle = () => screen.getByTestId('check-circle');
const disc = () => screen.queryByTestId('check-disc');
const scale = () => Number(drawnStyle(disc()!).transform?.[0]?.scale);
const drawn = () => symbolsOf(circle());

test('What was already ticked does not play', async () => {
  await render(<CheckCircle checked />);

  expect(disc()).toBeNull();
  expect(styleOf(circle())).toMatchObject({ backgroundColor: accent, borderColor: accent });
  expect(drawn()).toEqual(['checkmark']);
});

test('A tick is drawn', async () => {
  await render(<CheckCircle checked={false} empty="plus" />);
  const { width, height } = styleOf(circle());

  await screen.rerender(<CheckCircle checked empty="plus" />);
  expect(scale()).toBe(0);
  expect(drawn()).toEqual(['plus', 'checkmark']);
  await pass(50);
  expect(scale()).toBeGreaterThan(0);
  expect(scale()).toBeLessThan(1);
  await over();

  expect(disc()).toBeNull();
  expect(styleOf(circle())).toMatchObject({ backgroundColor: accent, width, height });
  expect(drawn()).toEqual(['checkmark']);
});

test('unticked, its disc goes back and nothing is left of it', async () => {
  await render(<CheckCircle checked />);
  await screen.rerender(<CheckCircle checked={false} />);
  await pass(50);
  expect(scale()).toBeLessThan(1);
  expect(drawn()).toEqual(['checkmark']);
  await over();

  expect(disc()).toBeNull();
  expect(styleOf(circle())).toMatchObject({
    backgroundColor: 'transparent',
    borderColor: textMuted,
  });
  expect(drawn()).toEqual([]);
});

test('A choice changes at once with reduced motion', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await render(<CheckCircle checked={false} />);
  await act(async () => undefined);
  await screen.rerender(<CheckCircle checked />);

  expect(disc()).toBeNull();
  expect(styleOf(circle()).backgroundColor).toBe(accent);
});

test('the check of a choice is taken back, while VoiceOver says it is no longer chosen', async () => {
  const row = (selected: boolean) => (
    <ChoiceRow label="Recette" selected={selected} onPress={() => undefined} />
  );
  const choice = () => screen.getByRole('button', { name: 'Recette' });
  await render(row(true));
  await screen.rerender(row(false));

  expect(choice()).not.toBeSelected();
  expect(symbolsOf(choice())).toEqual(['checkmark']);
  await over();
  expect(symbolsOf(choice())).toEqual([]);
});
