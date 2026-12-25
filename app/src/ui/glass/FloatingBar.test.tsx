// What floats at the bottom of a screen, and the fade behind it (floating-bars, glass-bars design D3).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { TabBarProvider } from '@/ui/tabBar';
import tokens from '@/ui/theme/tokens.json';

import { FloatingBar } from './FloatingBar';
import { PageFade } from './PageFade';

const { background } = tokens.colors.light;
const hidden = { includeHiddenElements: true };

const reduceMotion = (reduced: boolean) =>
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
beforeEach(() => reduceMotion(false));

/** On a phone that keeps this many points at its bottom. */
async function show(element: ReactElement, bottom: number) {
  await render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, left: 0, right: 0, bottom }}>
      <TabBarProvider>{element}</TabBarProvider>
    </SafeAreaInsetsContext.Provider>,
  );
  await act(async () => undefined);
}
const styleOf = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id, hidden).props.style) as Record<string, unknown>;

const aBar = (onHeight: (height: number) => void = () => undefined) => (
  <FloatingBar testID="bar" onHeight={onHeight}>
    <Text>Corriger</Text>
  </FloatingBar>
);

test.each([
  ['right above the home indicator', 34, 34, 60],
  ['away from the bottom of a phone without one, which counts in its height', 0, 16, 60 + 16],
])('a bar floats %s', async (_name, inset, bottom, told) => {
  const heights: number[] = [];
  await show(
    aBar((height) => heights.push(height)),
    inset,
  );

  expect(styleOf('bar')).toMatchObject({ position: 'absolute', left: 16, right: 16, bottom });
  // Around its controls, touches go to the page.
  expect(screen.getByTestId('bar')).toHaveProp('pointerEvents', 'box-none');
  await fireEvent(screen.getByTestId('bar'), 'layout', {
    nativeEvent: { layout: { x: 16, y: 700, width: 361, height: 60 } },
  });
  expect(heights).toEqual([told]);
});

test('it rises into place, by its place alone: iOS draws no glass under an opacity', async () => {
  await show(aBar(), 34);
  const { animationName, animationDuration } = styleOf('bar');
  const { from, to } = animationName as Record<'from' | 'to', { transform: object[] }>;

  expect(Object.keys(from)).toEqual(['transform']);
  expect(from.transform).toEqual([{ translateY: expect.any(Number) }]);
  // From under the edge of the screen, where the tabs go.
  expect((from.transform[0] as { translateY: number }).translateY).toBeGreaterThanOrEqual(34 + 52);
  expect(to).toEqual({ transform: [{ translateY: 0 }] });
  expect(animationDuration).toBeLessThanOrEqual(300);
  await screen.unmount();

  reduceMotion(true);
  await show(aBar(), 34);
  expect(styleOf('bar').animationName).toBeUndefined();
});

test.each([
  [34, 34],
  [0, 16],
])(
  'the page fades into its colour, whole at the lower edge of the bar (%d)',
  async (inset, edge) => {
    await show(<PageFade height={60} />, inset);

    expect(styleOf('page-fade')).toMatchObject({
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      // Clear a little above what floats.
      height: inset + 60 + tokens.spacing.xxl,
      backgroundImage: `linear-gradient(to top, ${background} ${edge}px, ${background}00)`,
    });
    expect(screen.getByTestId('page-fade', hidden)).toHaveProp('pointerEvents', 'none');
  },
);
