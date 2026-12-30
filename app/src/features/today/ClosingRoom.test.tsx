// The room of a block that leaves Aujourd'hui, with the real engine of Reanimated (fluid-changes design D1).
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, View } from 'react-native';

import type { FakeView } from '@/testing/press';
import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import { Fold } from '@/ui/motion/Fold';
import { movements } from '@/ui/motion/movements';

import { ClosingRoom } from './ClosingRoom';

jest.unmock('react-native-reanimated');

const HEIGHT = 300;

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue({ x: 0, y: 0, width: 300, height: HEIGHT } as never);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const height = () => {
  const room = screen.queryByTestId('closing-room', { includeHiddenElements: true });
  return room === null ? null : (drawnStyle(room) as { height?: number | string }).height;
};

test('the room of a block that leaves closes, then is nothing', async () => {
  const { rerender } = await render(<ClosingRoom there height={HEIGHT} />);
  expect(height()).toBeNull();

  await rerender(<ClosingRoom there={false} height={HEIGHT} />);
  await pass(80);
  expect(height()).toBeGreaterThan(0);
  expect(height()).toBeLessThan(HEIGHT);
  await pass(movements.fold.duration + 50);
  expect(height()).toBeNull();
});

test('a block that never was leaves no room', async () => {
  await render(<ClosingRoom there={false} height={null} />);
  expect(height()).toBeNull();
});

test('the block back meanwhile takes its room again', async () => {
  const { rerender } = await render(<ClosingRoom there={false} height={HEIGHT} />);
  await pass(80);
  await rerender(<ClosingRoom there height={HEIGHT} />);
  expect(height()).toBeNull();
});

test('with reduced motion, it is gone at once', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  // The rest of the page, which has long read the setting.
  const page = (there: boolean) => (
    <>
      <Fold open>{null}</Fold>
      <ClosingRoom there={there} height={HEIGHT} />
    </>
  );
  const { rerender } = await render(page(true));
  await act(async () => undefined);
  await rerender(page(false));
  await act(async () => undefined);
  expect(height()).toBeNull();
});
