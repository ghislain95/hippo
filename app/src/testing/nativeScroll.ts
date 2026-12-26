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

type Scrolled = { props: { horizontal?: boolean | null } };

/** One for the views that scroll up and down, one for those that scroll sideways. */
const TAGS = { y: 7, x: 8 };

/**
 * Before the drawing. Gives the function that scrolls what follows a scroll view (`useFollowedScroll`)
 * to `y`, or a horizontal one to `x`, on the UI thread alone, `ms` after the last time: a frame at 60
 * images a second. Neither moves what follows the other.
 */
export function followNativeScroll(): (to: number | { x: number }, ms?: number) => Promise<void> {
  jest
    .mocked((ScrollView as unknown as { prototype: { getScrollableNode: () => number } }).prototype)
    .getScrollableNode.mockImplementation(function (this: Scrolled) {
      return this.props.horizontal ? TAGS.x : TAGS.y;
    });
  const registered = jest.spyOn(WorkletEventHandler.prototype, 'registerForEvents');
  registered.mockClear();
  return async (to, ms = 16) => {
    const sideways = typeof to === 'object';
    const contentOffset = sideways ? { x: to.x, y: 0 } : { x: 0, y: to };
    const handlers = registered.mock.calls.flatMap(([tag], index) =>
      tag === (sideways ? TAGS.x : TAGS.y)
        ? [registered.mock.contexts[index] as unknown as Handler]
        : [],
    );
    if (handlers.length === 0) {
      throw new Error('Nothing follows a scroll view');
    }
    await act(async () => {
      jest.advanceTimersByTime(ms);
      new Set(handlers).forEach(({ worklet }) => worklet({ contentOffset }));
    });
    // The frame that draws it.
    await act(async () => jest.advanceTimersByTime(1));
  };
}
