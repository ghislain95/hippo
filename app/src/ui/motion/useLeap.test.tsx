// One short movement to a far place (dive design D5), on the real engine of Reanimated.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Animated from 'react-native-reanimated';

import { drawnStyle } from '@/testing/motion';

import { useLeap } from './useLeap';

jest.unmock('react-native-reanimated');
// What the UI thread asks of JavaScript waits for its turn, as in the app: an error in it stops it alone.
jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));

/** A page that leaps down once touched. */
function Page({ land }: { land: () => void }) {
  const { style, leap } = useLeap();
  return <Animated.View testID="page" style={style} onTouchEnd={() => leap('down', land)} />;
}

const page = () => screen.getByTestId('page');
const opacity = () => drawnStyle(page()).opacity;
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

async function leapTo(land: () => void) {
  await render(<Page land={land} />);
  await fireEvent(page(), 'touchEnd', {});
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('the page lands out of sight, then is back', async () => {
  const seen: unknown[] = [];
  await leapTo(() => seen.push(opacity()));
  await advance(100);
  expect(seen).toEqual([]);

  await advance(100);
  await advance(400);
  expect(seen).toEqual([0]);
  expect(opacity()).toBe(1);
});

test('it is back even when nothing could be reached', async () => {
  const thrown: unknown[] = [];
  // As in the app, where an error that nobody catches stops its own job only; the one of the fake
  // clock would play the job again at each step.
  jest.spyOn(globalThis, 'queueMicrotask').mockImplementation((job) => {
    Promise.resolve()
      .then(job)
      .catch((error: unknown) => thrown.push(error));
  });
  await leapTo(() => {
    throw new Error('no such place');
  });
  await advance(200);
  expect(thrown).toEqual([new Error('no such place')]);

  await advance(400);
  expect(opacity()).toBe(1);
});
