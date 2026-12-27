// A small drawing that a pen draws (living-fiche design D7). jest plays no CSS transition: what is
// checked is where it is, and how it gets there.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, View } from 'react-native';

import { styleOf } from '@/testing/renderApp';
import { resetSettings } from '@/testing/settings';

import { Unrolled } from './Unrolled';

beforeEach(resetSettings);

const sign = (there: boolean) => (
  <Unrolled there={there}>
    <View style={{ width: 20, height: 10 }} />
  </Unrolled>
);
const places = () =>
  ['unrolled', 'unrolled-content'].map((testID) => {
    const { transform, transitionDuration } = styleOf(screen.getByTestId(testID));
    return { transform, transitionDuration };
  });
const at = (x: string, transitionDuration?: number) => ({
  transform: [{ translateX: x }],
  transitionDuration,
});

test('it is cut to nothing until it is there, then drawn from its left end, and taken back', async () => {
  const { rerender } = await render(sign(false));
  expect(styleOf(screen.getByTestId('unrolled')).overflow).toBe('hidden');
  // The frame goes one way and the drawing the other: it stays at its place, and only its cut moves.
  expect(places()).toEqual([at('-100%', 360), at('100%', 360)]);

  await rerender(sign(true));
  expect(places()).toEqual([at('0%', 360), at('0%', 360)]);

  await rerender(sign(false));
  expect(places()).toEqual([at('-100%', 360), at('100%', 360)]);
});

test('with reduced motion it is there at once', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const { rerender } = await render(sign(false));
  await act(async () => undefined);
  await rerender(sign(true));

  expect(places()).toEqual([at('0%'), at('0%')]);
});
