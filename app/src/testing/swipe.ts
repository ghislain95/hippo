// Driving the swipe of a row (`ui/SwipeRow`, `ui/useSwipe`) as React Native would: a finger put
// down, moved sideways, lifted or taken away by iOS. A line of an edition and the card of
// « Reprendre la lecture » alike (reading-gestures design D6). Those of « À lire »: `testing/pan`.
import { StyleSheet } from 'react-native';
import { act, screen, within } from 'expo-router/testing-library';

import { settle, textOf } from '@/testing/renderApp';

/** The width given to a swiped row: the iPhone 18 Pro's, inset by the cards. */
export const SWIPE_WIDTH = 360;

type Host = ReturnType<typeof screen.getByRole>;

/** The view around a row that holds its swipe (`SwipeRow`); null on a row that does not swipe. */
export function swipeHostOf(element: Host): Host | null {
  let node: Host | null = element;
  while (node !== null && node.props.onMoveShouldSetResponderCapture === undefined) {
    node = node.parent as Host | null;
  }
  return node;
}

const touchAt = (x: number) => {
  const touch = { pageX: x, pageY: 300, locationX: x, locationY: 30, identifier: 1, timestamp: 0 };
  return { nativeEvent: { ...touch, touches: [touch], changedTouches: [touch] } };
};

let swiped: { host: Host; x: number } | null = null;

/**
 * Puts a finger on this row and moves it sideways by `share` of its width, to the `right` or the
 * `left`, as React Native asks the row: false when the row does not take it.
 */
export async function startSwipe(
  element: Host,
  side: 'right' | 'left',
  share: number,
): Promise<boolean> {
  const host = swipeHostOf(element);
  if (host === null) {
    return false;
  }
  await act(async () =>
    host.props.onLayout({
      nativeEvent: { layout: { x: 0, y: 0, width: SWIPE_WIDTH, height: 80 } },
    }),
  );
  const from = SWIPE_WIDTH / 2;
  const x = from + (side === 'right' ? 1 : -1) * share * SWIPE_WIDTH;
  host.props.onStartShouldSetResponderCapture(touchAt(from));
  if (!host.props.onMoveShouldSetResponderCapture(touchAt(x))) {
    return false;
  }
  await act(async () => {
    host.props.onResponderGrant(touchAt(x));
    host.props.onResponderMove(touchAt(x));
  });
  swiped = { host, x };
  return true;
}

/** Moves the finger of `startSwipe` to `share` of the row's width from where it started. */
export async function moveSwipe(side: 'right' | 'left', share: number): Promise<void> {
  const held = swiped;
  if (held === null) {
    return;
  }
  const x = SWIPE_WIDTH / 2 + (side === 'right' ? 1 : -1) * share * SWIPE_WIDTH;
  await act(async () => held.host.props.onResponderMove(touchAt(x)));
  swiped = { host: held.host, x };
}

/** Lifts the finger of `startSwipe`, and nothing more. */
export async function liftSwipe(): Promise<void> {
  const held = swiped;
  swiped = null;
  if (held !== null) {
    await act(async () => held.host.props.onResponderRelease(touchAt(held.x)));
  }
}

/** Lifts the finger of `startSwipe`, then lets the action, its message and the copy end. */
export async function releaseSwipe(): Promise<void> {
  await liftSwipe();
  await settle();
  await settle();
}

/** iOS takes the touch of `startSwipe` away (a call, the Control Centre). */
export async function interruptSwipe(): Promise<void> {
  const held = swiped;
  swiped = null;
  if (held !== null) {
    await act(async () => held.host.props.onResponderTerminate(touchAt(held.x)));
  }
  await settle();
}

/** What shows under the row being swiped: its word and its colour; null when nothing does. */
export function underSwipe(): { word: string; colour: unknown } | null {
  const background = screen.queryByTestId('swipe-background', { includeHiddenElements: true });
  if (background === null) {
    return null;
  }
  return {
    word: textOf(within(background).getAllByText(/.+/, { includeHiddenElements: true })[0]!),
    colour: StyleSheet.flatten(background.props.style).backgroundColor,
  };
}

/** How far this row is moved sideways. */
export function offsetOf(element: Host): number {
  const host = swipeHostOf(element);
  const moving = host?.children.find(
    (child) => typeof child !== 'string' && child.props.testID === 'swipe-moving',
  );
  const transform =
    typeof moving === 'object' ? StyleSheet.flatten(moving?.props.style).transform : undefined;
  const translate = (transform as { translateX?: number }[] | undefined)?.find(
    (part) => part.translateX !== undefined,
  );
  return translate?.translateX ?? 0;
}
