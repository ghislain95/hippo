// What iOS tells Reanimated of a scroll, which jest does not play: a view has no native tag here, and
// `registerForEvents` does nothing. Only in a file that runs the real engine:
// `jest.unmock('react-native-reanimated')`. Imported by tests only.
import { act } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

type Handler = { worklet: (event: { contentOffset: { x: number; y: number } }) => void };

// An inner file, with its extension: the one jest runs, not the `.native` one beside it.
const { WorkletEventHandler } = jest.requireActual<{
  WorkletEventHandler: { prototype: { registerForEvents: (tag: number) => void } };
}>('react-native-reanimated/lib/module/WorkletEventHandler.js');

const TAG = 7;

/**
 * Before the drawing. Gives the function that scrolls what follows a scroll view (`useFollowedScroll`)
 * to `y`, on the UI thread alone, `ms` after the last time: a frame at 60 images a second.
 */
export function followNativeScroll(): (y: number, ms?: number) => Promise<void> {
  jest
    .mocked((ScrollView as unknown as { prototype: { getScrollableNode: () => number } }).prototype)
    .getScrollableNode.mockReturnValue(TAG);
  const registered = jest.spyOn(WorkletEventHandler.prototype, 'registerForEvents');
  registered.mockClear();
  return async (y, ms = 16) => {
    const handlers = registered.mock.calls.flatMap(([tag], index) =>
      tag === TAG ? [registered.mock.contexts[index] as unknown as Handler] : [],
    );
    if (handlers.length === 0) {
      throw new Error('Nothing follows a scroll view');
    }
    await act(async () => {
      jest.advanceTimersByTime(ms);
      new Set(handlers).forEach(({ worklet }) => worklet({ contentOffset: { x: 0, y } }));
    });
    // The frame that draws it.
    await act(async () => jest.advanceTimersByTime(1));
  };
}
