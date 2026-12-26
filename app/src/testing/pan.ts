// A finger that takes the card in front sideways (`ui/motion/CardDeck`), as Gesture Handler tells it.
// The thresholds of iOS (12 points sideways, given up after 12 points up or down) are the library's:
// jest starts where the pan does. Only with fake timers. Imported by tests only.
import { act } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import {
  createGestureController,
  type GestureController,
} from 'react-native-gesture-handler/jest-utils';

/** Tells an event to the app, then what the finger's thread tells React. */
const tell = (event: () => void) =>
  act(async () => {
    event();
    // Jest's timers hold the microtasks too; no time goes by.
    jest.advanceTimersByTime(0);
  });

/** What is pressed just before or after the finger lets go, React drawing nothing in between. */
type Around = { before?: () => void; after?: () => void };

let held: { finger: GestureController; dx: number } | null = null;

const points = (share: number) => share * Dimensions.get('window').width;

/** Lays a finger on the card in front, which it does not move yet. */
export async function touchCard(): Promise<void> {
  const finger = createGestureController('card-pan');
  await tell(() => finger.begin({ x: 0, y: 0 }));
}

/** Takes the card in front, and moves it by `share` of the width of the screen: left when negative. */
export async function takeCard(share: number): Promise<void> {
  // Resolved at each event: the pan of the card in front then.
  const finger = createGestureController('card-pan');
  await tell(() => {
    finger.begin({ x: 0, y: 0 });
    finger.activate({ x: 0, y: 0, translationX: 0, velocityX: 0 });
  });
  held = { finger, dx: 0 };
  await moveCard(share);
}

/** Moves the finger to `share` of the width from where it took the card. */
export async function moveCard(share: number): Promise<void> {
  const dx = points(share);
  await tell(() => held?.finger.update({ translationX: dx, velocityX: 0 }));
  if (held !== null) {
    held = { ...held, dx };
  }
}

/** Lifts the finger, at this speed in points a second. */
export async function letGo(velocityX = 0, { before, after }: Around = {}): Promise<void> {
  const last = held;
  held = null;
  await act(async () => {
    before?.();
    last?.finger.end({ translationX: last.dx, velocityX });
    jest.advanceTimersByTime(0);
    after?.();
  });
}

/** iOS takes the touch away (a call, the Control Centre). */
export async function interruptCard(): Promise<void> {
  const last = held;
  held = null;
  await tell(() => last?.finger.cancel({ translationX: last.dx, velocityX: 0 }));
}
