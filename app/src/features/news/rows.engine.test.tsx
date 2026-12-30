// The controls of « Ta veille » as they change, with the real engine (fluid-changes design D4).
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import type { FakeView } from '@/testing/press';
import { contrast } from '@/ui/colour';
import { movements } from '@/ui/motion/movements';
import { themeFor } from '@/ui/theme/theme';

import { NoticeBar } from './NoticeBar';
import { SwitchRow } from './SwitchRow';
import { TickRow } from './TickRow';

jest.unmock('react-native-reanimated');
jest.mock('expo-router', () => ({
  ...jest.requireActual<object>('expo-router'),
  useIsFocused: () => true,
}));
const mockNotice = jest.fn<{ text: string; done: boolean } | null, []>();
jest.mock('./NewsNotices', () => ({ useNewsNotice: () => mockNotice() }));
jest.mock('./useNewsWrites', () => ({ useNewsSending: () => false }));

const hidden = { includeHiddenElements: true };

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue({ x: 0, y: 0, width: 300, height: 40 } as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

describe('The tick of a row', () => {
  const row = (ticked: boolean) => (
    <TickRow name="Java" label="Java" ticked={ticked} onPress={() => undefined} />
  );
  const tick = () => {
    const { style, jestInlineStyle } = screen.getByTestId('tick', hidden).props;
    const { opacity, transform } = StyleSheet.flatten(style);
    return { opacity, transform, ...StyleSheet.flatten(jestInlineStyle) } as Record<
      string,
      unknown
    >;
  };

  test('grows in its circle, and is told at once', async () => {
    const { rerender } = await render(row(false));
    expect(tick().opacity).toBe(0);
    await rerender(row(true));
    expect(screen.getByRole('checkbox', { checked: true })).toBeOnTheScreen();
    expect(tick()).toMatchObject({
      opacity: 1,
      transform: [{ scale: 1 }],
      transitionDuration: movements.turn.duration,
    });
  });

  test('is there at once with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const { rerender } = await render(row(false));
    await act(async () => undefined);
    await rerender(row(true));
    expect(tick().opacity).toBe(1);
    expect(tick().transitionDuration).toBeUndefined();
  });
});

test('a switch that is on has the accent of the theme, seen on its row in both', async () => {
  await render(
    <SwitchRow name="Zinc" label="Zinc" switchLabel="Zinc" on onChange={async () => true} />,
  );
  const [control] = screen.root!.queryAll(({ props }) => props.onTintColor !== undefined);
  expect(control?.props.onTintColor).toBe(themeFor('light').colors.accent);
  for (const { colors } of [themeFor('light'), themeFor('dark')]) {
    expect(contrast(colors.accent, colors.surface)).toBeGreaterThanOrEqual(3);
  }
});

test('the notice grows, then leaves with its text, which VoiceOver no longer reads', async () => {
  const bar = () => (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 393, height: 852 },
        insets: { top: 0, left: 0, right: 0, bottom: 34 },
      }}
    >
      <NoticeBar />
    </SafeAreaProvider>
  );
  const height = () => {
    const place = screen.queryByTestId('news-notice', hidden);
    return place === null ? null : (drawnStyle(place) as { height?: number | string }).height;
  };
  mockNotice.mockReturnValue(null);
  const { rerender } = await render(bar());
  expect(height()).toBeNull();

  mockNotice.mockReturnValue({ text: 'Zinc ajoutée', done: true });
  await rerender(bar());
  expect(height()).toBe(0);
  expect(screen.getByText('Zinc ajoutée')).toBeOnTheScreen();
  await pass(movements.unfold.duration);
  await pass(50);
  expect(height()).toBe('auto');

  mockNotice.mockReturnValue(null);
  await rerender(bar());
  await pass(80);
  expect(screen.queryByText('Zinc ajoutée')).toBeNull();
  expect(screen.getByText('Zinc ajoutée', hidden)).toBeTruthy();
  await pass(movements.fold.duration);
  await pass(50);
  expect(height()).toBeNull();
});
