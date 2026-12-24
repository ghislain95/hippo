// What holds the launch screen and shows the app (capture-and-states design D1), without the app:
// whatever fails while it starts, the launch screen leaves.
import { act, render } from '@testing-library/react-native';

import { captureConsole } from '@/testing/captureConsole';
import { resetLaunchScreen, type FakeLaunchScreen } from '@/testing/fakeLaunchScreen';

import { holdLaunchScreen, LAUNCH_LIMIT_MS, showApp } from './launchScreen';

const native = jest.requireMock<typeof import('expo-splash-screen')>('expo-splash-screen');
let launch: FakeLaunchScreen;

beforeEach(() => {
  jest.useFakeTimers();
  launch = resetLaunchScreen();
});

afterEach(() => {
  showApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('held, it outlives the first drawing; then the app is shown once', () => {
  holdLaunchScreen();
  launch.drawn();
  expect(launch.shown).toBe(true);

  const hide = jest.spyOn(native, 'hide');
  showApp();
  showApp();
  jest.advanceTimersByTime(LAUNCH_LIMIT_MS * 2);

  expect(hide).toHaveBeenCalledTimes(1);
  expect(launch.shown).toBe(false);
});

test('the limit is 1.5 seconds', () => {
  expect(LAUNCH_LIMIT_MS).toBe(1_500);
  holdLaunchScreen();
  jest.advanceTimersByTime(1_499);
  expect(launch.shown).toBe(true);
  jest.advanceTimersByTime(1);
  expect(launch.shown).toBe(false);
});

test('the limit runs before anything is asked of iOS', () => {
  const running: number[] = [];
  const count = () => void running.push(jest.getTimerCount());
  jest.spyOn(native, 'setOptions').mockImplementation(count);
  jest.spyOn(native, 'preventAutoHideAsync').mockImplementation(async () => {
    count();
    return true;
  });

  holdLaunchScreen();

  expect(running).toEqual([1, 1]);
});

test('an exception while the app mounts does not keep it', async () => {
  captureConsole();
  const Broken = () => {
    throw new Error('a screen that cannot be drawn');
  };
  holdLaunchScreen();
  launch.drawn();

  await expect(render(<Broken />)).rejects.toThrow('a screen that cannot be drawn');
  expect(launch.shown).toBe(true);
  await act(async () => jest.advanceTimersByTime(LAUNCH_LIMIT_MS));

  expect(launch.shown).toBe(false);
});

test.each(['setOptions', 'preventAutoHideAsync'] as const)(
  'when iOS refuses %s, the app starts and the launch screen leaves',
  async (refused) => {
    jest.spyOn(native, refused).mockImplementation(() => {
      throw new Error('refused');
    });

    expect(holdLaunchScreen).not.toThrow();
    jest.advanceTimersByTime(LAUNCH_LIMIT_MS);

    expect(launch.shown).toBe(false);
  },
);

test('a refusal that comes later is not an error of the app', async () => {
  jest.spyOn(native, 'preventAutoHideAsync').mockRejectedValue(new Error('refused'));
  holdLaunchScreen();
  // An unhandled rejection would fail this test.
  await jest.advanceTimersByTimeAsync(LAUNCH_LIMIT_MS);
  expect(launch.shown).toBe(false);
});

test('the entry of the app holds it as it is loaded', () => {
  jest.isolateModules(() => {
    jest.requireActual('./holdAtStart');
  });
  launch.drawn();
  expect(launch.shown).toBe(true);
  jest.advanceTimersByTime(LAUNCH_LIMIT_MS);
});
