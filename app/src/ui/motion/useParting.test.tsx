// What parts the neighbours of a tile, apart from any screen (cards-that-open design D6), with the real
// engine of Reanimated. On the shelves: `features/library/shelves/parting.test.tsx`.
import { act, renderHook } from '@testing-library/react-native';
// eslint-disable-next-line no-restricted-imports -- it stands for the setting read at the launch, which the app must not follow
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';

import { resetReducedMotion } from '@/testing/motion';

import { movements } from './movements';
import { useParting } from './parting';

jest.unmock('react-native-reanimated');

const mockScreen = {
  listeners: new Set<() => void>(),
  isFocused: jest.fn(() => true),
  addListener: (_: string, listener: () => void) => {
    mockScreen.listeners.add(listener);
    return () => mockScreen.listeners.delete(listener);
  },
};
jest.mock('@/ui/stackNavigation', () => ({ useStackNavigation: () => mockScreen }));

const LINES = [[1, 2]];
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  mockScreen.isFocused.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
});

test('the setting of now decides, not the one Reanimated read at the launch', async () => {
  jest.spyOn(console, 'warn').mockImplementation();
  const { result } = await renderHook(() => useParting(LINES), {
    wrapper: ({ children }) => (
      <>
        <ReducedMotionConfig mode={ReduceMotion.Always} />
        {children}
      </>
    ),
  });

  await act(async () => result.current.part(1));
  await wait(100);

  expect(result.current.apart.get()).toBeGreaterThan(0);
  expect(result.current.apart.get()).toBeLessThan(1);
  await wait(movements.aside.duration);
  expect(result.current.apart.get()).toBe(1);
});

test('once the shelves have gone, nothing is heard nor awaited', async () => {
  const { result, unmount } = await renderHook(() => useParting(LINES));
  // As long as they are there, a page that did not open is seen a second later.
  await act(async () => result.current.part(1));
  await wait(1_000);
  expect(mockScreen.isFocused).toHaveBeenCalledTimes(1);
  expect(mockScreen.listeners.size).toBeGreaterThan(0);
  await act(async () => result.current.part(2));

  await unmount();

  expect(mockScreen.listeners.size).toBe(0);
  await wait(5_000);
  expect(mockScreen.isFocused).toHaveBeenCalledTimes(1);
});
