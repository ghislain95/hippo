import { act, renderHook } from '@testing-library/react-native';

import { NewsNotices, useNewsNotice, useTellNews } from './NewsNotices';

describe('what the watch says in passing', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('gives a second notice its own four seconds', async () => {
    const { result } = await renderHook(() => ({ tell: useTellNews(), notice: useNewsNotice() }), {
      wrapper: NewsNotices,
    });
    await act(() => result.current.tell({ text: 'Octet ajoutée', done: true }));
    await act(() => jest.advanceTimersByTime(3_000));
    await act(() => result.current.tell({ text: 'Zinc ajoutée', done: true }));
    await act(() => jest.advanceTimersByTime(3_000));
    expect(result.current.notice?.text).toBe('Zinc ajoutée');
    await act(() => jest.advanceTimersByTime(1_000));
    expect(result.current.notice).toBeNull();
  });
});
