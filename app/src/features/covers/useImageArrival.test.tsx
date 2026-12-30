import { act, renderHook } from '@testing-library/react-native';

import { resetReducedMotion } from '@/testing/motion';
import { tellSetting } from '@/testing/settings';

import { movements } from '@/ui/motion/movements';

import { useImageArrival } from './useImageArrival';

beforeEach(() => {
  jest.useFakeTimers();
  resetReducedMotion();
});
afterEach(() => jest.useRealTimers());

const arrival = (id: string) => renderHook(() => useImageArrival(id));

test('an image that was waited for fades in, then is simply there the next time', async () => {
  const { result } = await arrival('waited');
  expect(result.current.style).toMatchObject({ opacity: 0 });

  jest.advanceTimersByTime(400);
  await act(async () => result.current.onLoad());
  expect(result.current.style).toMatchObject({ opacity: 1, transitionProperty: 'opacity' });

  // Faded, it has no transition left: hidden, then shown again, it is there at once.
  await act(async () => jest.advanceTimersByTime(movements.turn.duration));
  expect(result.current.style).toBeNull();

  const again = await arrival('waited');
  expect(again.result.current.style).toBeNull();
});

test('one that the system had kept is there at once', async () => {
  const { result } = await arrival('kept');
  jest.advanceTimersByTime(30);
  await act(async () => result.current.onLoad());
  expect(result.current.style).toBeNull();
});

test('with reduced motion, it is there as soon as it is loaded', async () => {
  const { result } = await arrival('still');
  await act(async () => tellSetting('reduceMotionChanged', true));
  jest.advanceTimersByTime(400);
  await act(async () => result.current.onLoad());
  expect(result.current.style).toEqual({ opacity: 1 });
});
