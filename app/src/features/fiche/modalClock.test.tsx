// What covers a fiche whole is a `Modal` of React Native, the one place where iOS reads its `StatusBar`:
// it keeps the colour the clock had as it opened, until the app asks for another one.
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import * as ReactNative from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ImageViewer } from './ImageViewer';
import { StepMode } from './templates/StepMode';

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: () => Promise.resolve(),
  deactivateKeepAwake: () => Promise.resolve(),
}));

// The appearance iOS reports, read by useColorScheme.
let mockColorScheme: 'light' | 'dark' = 'light';
beforeEach(() => {
  mockColorScheme = 'light';
  jest.useFakeTimers();
  jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => mockColorScheme);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const ignore = () => undefined;
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** What the app asked iOS for last. */
async function asked(): Promise<unknown> {
  await jest.advanceTimersByTimeAsync(16);
  const { setStyle } = ReactNative.NativeModules.StatusBarManager as { setStyle: jest.Mock };
  return setStyle.mock.calls.at(-1)?.[0];
}

test.each<[name: string, () => ReactElement]>([
  ['an image', () => <ImageViewer source={{}} label="Capture" visible onClose={ignore} />],
  [
    '« Pas à pas »',
    () => <StepMode visible pages={[]} at={0} onPage={ignore} onClose={ignore} onDone={ignore} />,
  ],
])('the clock over %s follows the theme', async (_, draw) => {
  const shown = () => <SafeAreaProvider initialMetrics={METRICS}>{draw()}</SafeAreaProvider>;
  const { rerender } = await render(shown());
  expect(await asked()).toBe('dark-content');

  mockColorScheme = 'dark';
  await rerender(shown());
  expect(await asked()).toBe('light-content');
});
