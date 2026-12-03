import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { useNow } from './useNow';

let listeners: ((state: AppStateStatus) => void)[] = [];

beforeEach(() => {
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener as (state: AppStateStatus) => void);
    return {
      remove: () => {
        listeners = listeners.filter((other) => other !== listener);
      },
    };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const at = (date: string) => Date.parse(date);

async function advance(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

describe('The time is read again when it matters', () => {
  test('when the local day changes, and at each following midnight', async () => {
    jest.useFakeTimers({ now: at('2026-10-24T23:59:00+02:00') });
    const { result } = await renderHook(() => useNow());

    await advance(59_000);
    expect(result.current).toBe(at('2026-10-24T23:59:00+02:00'));
    await advance(1_000);
    expect(result.current).toBe(at('2026-10-25T00:00:00+02:00'));
    // A day of 25 hours.
    await advance(24 * 3_600_000);
    expect(result.current).toBe(at('2026-10-25T00:00:00+02:00'));
    await advance(3_600_000);
    expect(result.current).toBe(at('2026-10-26T00:00:00+01:00'));
  });

  test('when the app comes back to the foreground', async () => {
    jest.useFakeTimers({ now: at('2026-12-03T10:00:00+01:00') });
    const { result } = await renderHook(() => useNow());

    jest.setSystemTime(at('2026-12-05T10:00:00+01:00'));
    await act(async () => listeners.forEach((listener) => listener('background')));
    expect(result.current).toBe(at('2026-12-03T10:00:00+01:00'));
    await act(async () => listeners.forEach((listener) => listener('active')));

    expect(result.current).toBe(at('2026-12-05T10:00:00+01:00'));
  });

  test('each minute when asked to, and no more once it is no longer shown', async () => {
    jest.useFakeTimers({ now: at('2026-12-03T10:00:00+01:00') });
    const { result, unmount } = await renderHook(() => useNow('minute'));

    await advance(60_000);
    expect(result.current).toBe(at('2026-12-03T10:01:00+01:00'));
    const clear = jest.spyOn(globalThis, 'clearTimeout');
    await unmount();

    expect(listeners).toEqual([]);
    expect(clear).toHaveBeenCalled();
  });
});
