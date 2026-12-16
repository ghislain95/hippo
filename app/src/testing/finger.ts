// Test helper: fingers on the rows of « Organiser » (category-order design D9). Jest lays nothing
// out and has no responder system: this gives the rows their places, as iOS does, then asks the
// view around the list for the touch and sends it what React Native would. Imported by tests only.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { View } from 'react-native';

import { scrollCommands, setHeaderHeight, settle } from './renderApp';

type Host = ReturnType<typeof screen.getByTestId>;

/** The view around the list, under the native header, in the window. */
const AREA = { width: 390, height: 800 };
const HEADER = 100;
/** In the content: where the rows start, and what is left below them. */
const ROWS_TOP = 60;
const BELOW = 16;
const ROW = 50;
const HANDLE_X = AREA.width - 30;
const NAME_X = 100;

const area = () => screen.getByTestId('arrange-area');
const list = () => screen.getByTestId('arrange-list');
const rows = () => screen.getAllByTestId('arrange-row');

/** Where the list is, as its last scroll event told; at its top before any. */
let offset = -HEADER;
/** Higher rows, by name: a name on several lines. */
let heights: Record<string, number> = {};

const labelOf = (row: Host) => {
  const [labelled] = row.queryAll((node) => typeof node.props.accessibilityLabel === 'string');
  return String(labelled?.props.accessibilityLabel);
};
const nameOf = (row: Host) => labelOf(row).split(', ')[0] ?? '';
const heightOf = (row: Host) => heights[nameOf(row)] ?? ROW;

const layout = (y: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y, width: AREA.width, height } },
});

/** The height of the whole content. */
const contentHeight = () => ROWS_TOP + rows().reduce((sum, row) => sum + heightOf(row), 0) + BELOW;

/** Gives the list and its rows their places, as iOS does once they are drawn. */
async function layOutRows(): Promise<void> {
  await act(async () => {
    screen.getByTestId('arrange-rows').props.onLayout(layout(ROWS_TOP, contentHeight()));
    let y = 0;
    for (const row of rows()) {
      row.props.onLayout(layout(y, heightOf(row)));
      y += heightOf(row);
    }
    list().props.onContentSizeChange(AREA.width, contentHeight());
  });
}

/** Lays « Organiser » out once it is shown; `higher` gives the height of some rows, by name. */
export async function layOutArrange(higher: Record<string, number> = {}): Promise<void> {
  offset = -HEADER;
  heights = higher;
  down.clear();
  responding = false;
  // React Native's jest setup gives a View a `measure` that never answers.
  (View as unknown as { prototype: { measure: unknown } }).prototype.measure = (
    answer: (...frame: number[]) => void,
  ) => answer(0, 0, AREA.width, AREA.height, 0, 0);
  await setHeaderHeight(HEADER);
  await layOutRows();
  scrollCommands();
}

/** A place on the screen: a part of a row, from its top (0) to its bottom (1), or a height. */
export type Spot = { on: string; part?: number } | { y: number };

/** Below every row, whatever is drawn. */
export const belowEveryRow = (): Spot => ({ y: contentHeight() - BELOW / 2 - offset });

function heightOnScreen(spot: Spot): number {
  if ('y' in spot) {
    return spot.y;
  }
  let y = ROWS_TOP - offset;
  for (const row of rows()) {
    if (nameOf(row) === spot.on) {
      return y + (spot.part ?? 0.5) * heightOf(row);
    }
    y += heightOf(row);
  }
  throw new Error(`No row ${spot.on}, only ${rows().map(nameOf).join(', ')}`);
}

/** The fingers on the screen, by the identifier of their touch. */
const down = new Map<number, { x: number; y: number }>();
/** Whether the view around the list has the touch. */
let responding = false;

/** An event of one finger, with every one on the screen, as React Native gives it. */
function touchOf(finger: number, { x, y }: { x: number; y: number }) {
  const touch = (identifier: number, at: { x: number; y: number }) => ({
    identifier,
    pageX: at.x,
    pageY: at.y,
    locationX: 5,
    locationY: 5,
  });
  const changed = touch(finger, { x, y });
  const touches = [...down].map(([identifier, at]) => touch(identifier, at));
  return { nativeEvent: { ...changed, touches, changedTouches: [changed] } };
}

/**
 * Puts a finger on a row, on its handle unless said otherwise; whether the view around the list
 * took the touch. Not taken, it goes to the row or to the list, as anywhere in iOS. A view that has
 * the touch is not asked again for a second finger (`ResponderEventPlugin`).
 */
export async function putFinger(
  on: string,
  where: 'handle' | 'name' = 'handle',
  finger = 1,
): Promise<boolean> {
  await layOutRows();
  const at = { x: where === 'handle' ? HANDLE_X : NAME_X, y: heightOnScreen({ on }) };
  down.set(finger, at);
  if (responding) {
    return false;
  }
  const { props } = area();
  await act(async () => {
    responding = props.onStartShouldSetResponderCapture(touchOf(finger, at)) === true;
    if (responding) {
      props.onResponderGrant(touchOf(finger, at));
    }
  });
  return responding;
}

/** Moves the finger, then leaves it there for `ms`: long enough for a frame by default. */
export async function moveFinger(to: Spot, ms = 50, finger = 1): Promise<void> {
  await layOutRows();
  const at = { x: down.get(finger)?.x ?? HANDLE_X, y: heightOnScreen(to) };
  down.set(finger, at);
  await act(async () => area().props.onResponderMove(touchOf(finger, at)));
  await holdFinger(ms);
}

/**
 * Holds the finger still. The list answers each scroll command by an event, as iOS does; returns
 * the offsets it was sent to.
 */
export async function holdFinger(ms: number): Promise<number[]> {
  await settle(ms);
  const sent = scrollCommands().map((command) => (command as { y: number }).y);
  const to = sent.at(-1);
  if (to !== undefined) {
    await scrollArrange(to);
  }
  return sent;
}

/** Lifts a finger. The view is told so, then that it has no touch left once it was the last one. */
export async function liftFinger(finger = 1): Promise<void> {
  await layOutRows();
  const at = down.get(finger) ?? { x: 0, y: 0 };
  down.delete(finger);
  if (responding) {
    await act(async () => {
      const { props } = area();
      props.onResponderEnd?.(touchOf(finger, at));
      if (down.size === 0) {
        responding = false;
        props.onResponderRelease?.(touchOf(finger, at));
      }
    });
  }
  await settle(50);
}

/** Takes the touch away, as iOS does for a call: the view is told of an end first, as for a lift. */
export async function interruptFinger(): Promise<void> {
  const at = down.get(1) ?? { x: 0, y: 0 };
  down.clear();
  responding = false;
  await act(async () => {
    const { props } = area();
    props.onResponderEnd?.(touchOf(1, at));
    props.onResponderTerminate(touchOf(1, at));
  });
  await settle(50);
}

/** Drags a row by its handle and drops it, once the list has been still for long enough. */
export async function dragRow(name: string, to: Spot): Promise<void> {
  await settle(100);
  if (!(await putFinger(name))) {
    throw new Error(`The handle of ${name} did not take the touch`);
  }
  await moveFinger(to);
  await liftFinger();
}

/** Scrolls the list to `y`, as a scroll event tells it. */
export async function scrollArrange(y: number): Promise<void> {
  offset = y;
  await fireEvent.scroll(list(), { nativeEvent: { contentOffset: { x: 0, y } } });
}

/** Where a row starts on the screen. */
export const topOnScreen = (name: string): number => heightOnScreen({ on: name, part: 0 });

/** The furthest the list goes. */
export const endOfArrange = () => Math.max(-HEADER, contentHeight() - AREA.height);
