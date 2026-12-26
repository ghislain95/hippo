// A finger put on a control, held, lifted or taken by a scroll, as React Native's responder tells it:
// `fireEvent.press` presses and lifts at once, and shows nothing of the time between. Only with fake
// timers: without them the wait of a press never ends, and « does not move » passes for nothing.
// Imported by tests only.
import { act, type screen } from '@testing-library/react-native';
import { View } from 'react-native';

type Host = ReturnType<typeof screen.getByRole>;

/** Where a view is on the screen, in points; a text inside another has a size of 0. */
type Box = { x: number; y: number; width: number; height: number };

/** What React Native gives of a view: where it is, and the one it is in. */
export type FakeView = { getBoundingClientRect: () => Box; parentElement: FakeView | null };

/** A view that is there on the screen. */
export const viewAt = (box: Box, parentElement: FakeView | null = null): FakeView => ({
  getBoundingClientRect: () => box,
  parentElement,
});

type Touch = {
  /** Where the control is on the screen: jest lays nothing out. */
  control?: Box;
  /** The deepest view under the finger, the control by default; null for what tells no place. */
  target?: FakeView | null;
  /** Where the finger is, from the corner of that view. */
  at?: { x: number; y: number };
};

const CONTROL: Box = { x: 16, y: 200, width: 300, height: 80 };
const MIDDLE = { x: 150, y: 40 };

const eventOf = (
  { target = viewAt(CONTROL), at = MIDDLE }: Touch,
  { x, y, width, height }: Box = CONTROL,
): object => ({
  nativeEvent: {
    // From the root, which a control never counts from.
    pageX: x + at.x,
    pageY: y + at.y,
    locationX: at.x,
    locationY: at.y,
    touches: [],
    timestamp: 0,
  },
  persist: () => undefined,
  currentTarget: {
    /** Asked as the finger is laid: a finger that leaves it later gives the press up. */
    measure: (tell: (...frame: number[]) => void) => tell(0, 0, width, height, x, y),
  },
  target,
});

/** The view of a control that takes the touch: itself, or the closest one around it. */
function pressedHost(element: Host): Host | null {
  let node: Host | null = element;
  while (node !== null && node.props.onResponderGrant === undefined) {
    node = node.parent as Host | null;
  }
  return node;
}

/** Lets this time go by, in ms. */
export const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** The touch of the finger that is down. */
let finger: object = {};

/** Puts a finger on this control, if it takes the touch: nothing shows yet. */
export async function touchDown(element: Host, touch: Touch = {}): Promise<void> {
  const host = pressedHost(element);
  const { control = CONTROL } = touch;
  finger = eventOf({ target: viewAt(control), ...touch }, control);
  jest
    .spyOn((View as unknown as { prototype: FakeView }).prototype, 'getBoundingClientRect')
    .mockReturnValue(control);
  await act(async () => {
    if (host?.props.onStartShouldSetResponder?.() === true) {
      host.props.onResponderGrant(finger);
      // Told after the responder, in the same event (`dispatchNativeEvent.js` of React Native).
      host.props.onTouchStart?.(finger);
    }
  });
}

/** Moves the finger that is down by as many points. */
export async function movePress(element: Host, by: { x: number; y: number }): Promise<void> {
  const { nativeEvent, ...event } = finger as { nativeEvent: { pageX: number; pageY: number } };
  const [pageX, pageY] = [nativeEvent.pageX + by.x, nativeEvent.pageY + by.y];
  finger = { ...event, nativeEvent: { ...nativeEvent, pageX, pageY } };
  await act(async () => pressedHost(element)?.props.onResponderMove(finger));
}

/** Puts a finger on this control and leaves it there, long enough for the press to show. */
export async function holdPress(element: Host, touch?: Touch): Promise<void> {
  await touchDown(element, touch);
  await wait(180);
}

/** Lifts the finger. */
export async function liftPress(element: Host): Promise<void> {
  const host = pressedHost(element);
  await act(async () => host?.props.onResponderRelease(finger));
}

/** A scroll takes the touch from the control, as iOS does when the finger moves. */
export async function takeByScroll(element: Host): Promise<void> {
  const host = pressedHost(element);
  await act(async () => host?.props.onResponderTerminate(finger));
}
