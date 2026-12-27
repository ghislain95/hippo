// What is typed in is brought above the keyboard, and all that is under its field with `block`.
import { act, renderHook } from '@testing-library/react-native';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { DeviceEventEmitter, Dimensions, type ScrollView, type View } from 'react-native';

import { useRevealFocused } from './useRevealFocused';

const HEADER = 100;
const KEYBOARD = 300;

const wrapper = ({ children }: { children: ReactNode }) => (
  <HeaderHeightContext.Provider value={HEADER}>{children}</HeaderHeightContext.Provider>
);

/** A view laid out at `y`, which tells it. */
const laid = (y: number, height: number) => ({
  measureInWindow: (tell: (...box: number[]) => void) => tell(0, y, 0, height),
});

const { height: SCREEN } = Dimensions.get('window');

async function open(block: { current: ReturnType<typeof laid> | null }) {
  const scrollTo = jest.fn();
  const scroll = { current: { scrollTo, getNativeScrollRef: () => laid(0, SCREEN) } };
  const { result } = await renderHook(
    () =>
      useRevealFocused(
        scroll as unknown as RefObject<ComponentRef<typeof ScrollView>>,
        { current: laid(HEADER, 2 * SCREEN) } as unknown as RefObject<ComponentRef<typeof View>>,
        block as unknown as RefObject<ComponentRef<typeof View> | null>,
      ),
    { wrapper },
  );
  await act(async () => {
    DeviceEventEmitter.emit('keyboardDidShow', {
      endCoordinates: { screenX: 0, screenY: SCREEN - KEYBOARD, width: 400, height: KEYBOARD },
    });
  });
  return { scrollTo, reveal: () => act(async () => result.current()) };
}

test('a block under the keyboard is brought whole above it, again when it grows', async () => {
  // Its last 40 points are under the keyboard.
  const top = SCREEN - KEYBOARD - 160;
  const block = { current: laid(top, 200) };
  const { scrollTo, reveal } = await open(block);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  const [[{ y, animated }]] = scrollTo.mock.calls as [[{ y: number; animated: boolean }]];
  expect(animated).toBe(true);
  // The top of the page is at minus the header.
  expect(y).toBeGreaterThanOrEqual(40 - HEADER);

  block.current = laid(top, 230);
  await reveal();
  expect(scrollTo).toHaveBeenLastCalledWith({ y: y + 30, animated: true });
});

test('nothing moves while the block is not drawn', async () => {
  const { scrollTo } = await open({ current: null });
  expect(scrollTo).not.toHaveBeenCalled();
});
