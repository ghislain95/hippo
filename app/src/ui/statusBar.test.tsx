// What the clock is written in, as the tabs tell iOS (`useTabsStatusBar`). What the screens tell is proven
// on the app's real routes.
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { StatusBarHeld, StatusBarOver, StatusBarProvider, useTabsStatusBar } from './statusBar';

function Clock() {
  return <Text testID="clock">{useTabsStatusBar().statusBarStyle}</Text>;
}

type Grounds = { screen?: 'light' | 'dark'; held?: boolean; next?: 'light' | 'dark' };

const draw = ({ screen: under, held = false, next }: Grounds) => (
  <StatusBarProvider>
    <Clock />
    {under === undefined ? null : <StatusBarOver key="under" ground={under} />}
    {held ? <StatusBarHeld key="held" /> : null}
    {next === undefined ? null : <StatusBarOver key="next" ground={next} />}
  </StatusBarProvider>
);
const clock = () => screen.getByTestId('clock').props.children as unknown;

test('the last one mounted wins, then the page', async () => {
  const { rerender } = await render(draw({ screen: 'light', next: 'dark' }));
  expect(clock()).toBe('light');
  await rerender(draw({ screen: 'light' }));
  expect(clock()).toBe('dark');
  await rerender(draw({}));
  expect(clock()).toBe('dark');
});

test.each([
  ['a dark ground', 'dark', 'light', 'light', 'dark'],
  ['a light ground', 'light', 'dark', 'dark', 'light'],
] as const)(
  'held over %s, the clock keeps its colour whatever comes or goes under it',
  async (_, under, next, kept, after) => {
    const { rerender } = await render(draw({ screen: under }));
    await rerender(draw({ screen: under, held: true }));
    expect(clock()).toBe(kept);

    // The screen that comes tells its own, mounted last; the one that was there goes.
    await rerender(draw({ screen: under, held: true, next }));
    expect(clock()).toBe(kept);
    await rerender(draw({ held: true, next }));
    expect(clock()).toBe(kept);

    await rerender(draw({ next }));
    expect(clock()).toBe(after);
  },
);

test('held over a page that tells nothing, the clock keeps the colour of the theme', async () => {
  const { rerender } = await render(draw({}));
  await rerender(draw({ held: true }));
  await rerender(draw({ held: true, next: 'dark' }));

  expect(clock()).toBe('dark');
});
