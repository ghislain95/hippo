// A finger put on a control, held, lifted or taken by a scroll, as React Native's responder tells it:
// `fireEvent.press` presses and lifts at once, and shows nothing of the time between. Only with fake
// timers: without them the wait of a press never ends, and « does not move » passes for nothing.
// Imported by tests only.
import { act, type screen } from '@testing-library/react-native';

type Host = ReturnType<typeof screen.getByRole>;

const touch = {
  nativeEvent: { pageX: 10, pageY: 10, locationX: 10, locationY: 10, touches: [], timestamp: 0 },
  persist: () => undefined,
  currentTarget: { measure: () => undefined },
};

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

/** Puts a finger on this control, if it takes the touch: nothing shows yet. */
export async function touchDown(element: Host): Promise<void> {
  const host = pressedHost(element);
  await act(async () => {
    if (host?.props.onStartShouldSetResponder?.() === true) {
      host.props.onResponderGrant(touch);
    }
  });
}

/** Puts a finger on this control and leaves it there, long enough for the press to show. */
export async function holdPress(element: Host): Promise<void> {
  await touchDown(element);
  await wait(100);
}

/** Lifts the finger. */
export async function liftPress(element: Host): Promise<void> {
  const host = pressedHost(element);
  await act(async () => host?.props.onResponderRelease(touch));
}

/** A scroll takes the touch from the control, as iOS does when the finger moves. */
export async function takeByScroll(element: Host): Promise<void> {
  const host = pressedHost(element);
  await act(async () => host?.props.onResponderTerminate(touch));
}
