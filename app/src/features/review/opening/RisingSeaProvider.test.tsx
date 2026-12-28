// When the sea that opens the review is where (rising-sea design D1, D3, D5, D7), by a fake clock and with
// a `go` of the test. What is drawn of it is proven on the brick, what opens on the app (`opening.test.tsx`).
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import {
  AccessibilityInfo,
  Dimensions,
  Pressable,
  StyleSheet,
  Text,
  type ViewStyle,
} from 'react-native';

import { resetSettings, tellSetting } from '@/testing/settings';
import { EDITION_SEA } from '@/ui/art/water';
import { StatusBarOver, StatusBarProvider, useTabsStatusBar } from '@/ui/statusBar';
import tokens from '@/ui/theme/tokens.json';

import { useOpening, useOpenReview } from './openingSea';
import { RisingSeaProvider } from './RisingSeaProvider';
import { COVERS_MS, FALLS_MS, risesFor } from './seaClock';

// The read is proven on the app, with its real server.
jest.mock('./ReadAhead', () => {
  const { createElement: h } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ReadAhead: () => h(View, { testID: 'read-ahead' }) };
});

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const PHONE = { width: 402, height: 874 };
const RISES = risesFor(PHONE);

/** What the screen under the sea does; what it knows of the sea, at each of its drawings. */
const go = jest.fn<void, [abandon: () => void]>();
const drawnWith = jest.fn<void, [ReturnType<typeof useOpening>]>();
const opening = () => drawnWith.mock.lastCall![0];

function Today() {
  const open = useOpenReview();
  drawnWith(useOpening());
  return (
    <Pressable testID="button" onPress={() => open(EDITION_SEA.light, go)}>
      <Text>Faire la revue</Text>
    </Pressable>
  );
}

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const touch = () => fireEvent.press(screen.getByTestId('button'));
const sea = () => screen.queryByTestId('rising-sea-over', hidden);
const drawn = () => screen.queryAllByTestId('rising-sea', hidden).length;
/** How the sea answers a finger; null when it is not there. */
const touches = () => sea()?.props.pointerEvents ?? null;
/** What there is of it: over the screen, and the read that goes with it. */
const there = () => [
  drawn(),
  screen.queryAllByTestId('read-ahead', hidden).length,
  opening().covers(),
];
/** What stands under the sea for the review that iOS does not show yet. */
const page = () => screen.queryByTestId('rising-sea-page', hidden);
const [NONE, RISING, COVERING, FALLING] = [
  [0, 0, false],
  [1, 1, false],
  [1, 1, true],
  [1, 0, false],
];

/** What the clock is written in, as the tabs tell iOS. */
const written = jest.fn<void, [unknown]>();
const clock = () => written.mock.lastCall![0];
function Clock() {
  written(useTabsStatusBar().statusBarStyle);
  return null;
}

/** The app, with what its screens tell of the clock. */
const app = (told: ReactNode = null) => (
  <StatusBarProvider>
    <Clock />
    <RisingSeaProvider>
      <Today />
      {told}
    </RisingSeaProvider>
  </StatusBarProvider>
);

async function show(told?: ReactNode) {
  await render(app(told));
  await wait(0);
}

beforeEach(async () => {
  jest.useFakeTimers();
  resetSettings();
  go.mockReset();
  drawnWith.mockClear();
  await act(async () => Dimensions.set({ window: { ...window, ...PHONE } }));
});
afterEach(async () => {
  jest.useRealTimers();
  await act(async () => Dimensions.set({ window }));
});

test('the sea rises, covers while the review opens, falls, and is gone', async () => {
  await show();
  expect([there(), go.mock.calls.length]).toEqual([NONE, 0]);

  await touch();
  await wait(RISES - 1);
  expect([there(), go.mock.calls.length]).toEqual([RISING, 0]);
  await wait(1);
  expect([there(), go.mock.calls.length]).toEqual([COVERING, 1]);
  await wait(COVERS_MS - 1);
  expect(there()).toEqual(COVERING);
  await wait(1);
  expect(there()).toEqual(FALLING);
  await wait(FALLS_MS - 1);
  expect(there()).toEqual(FALLING);
  await wait(1);
  expect(there()).toEqual(NONE);

  await wait(60_000);
  expect([there(), go.mock.calls.length]).toEqual([NONE, 1]);
});

test('told that the review is shown, it falls sooner, and only while it covers', async () => {
  await show();
  await touch();
  await act(async () => opening().shown(true));
  expect(there()).toEqual(RISING);
  await wait(RISES);
  await wait(30);

  await act(async () => opening().shown(true));
  expect(there()).toEqual(FALLING);
  // Its fall has its whole time, whatever is told since.
  await wait(FALLS_MS - 1);
  await act(async () => opening().shown(true));
  expect(there()).toEqual(FALLING);
  await wait(1);
  expect([there(), go.mock.calls.length]).toEqual([NONE, 1]);
});

test("Aujourd'hui is not seen again before iOS shows the review, however long that takes", async () => {
  await show();
  await touch();
  await wait(RISES - 1);
  expect(page()).toBeNull();
  await wait(1);
  // Between what is there and the sea, whole, the colour of the page.
  const { children } = sea()!;
  expect([children[0], children.length]).toEqual([page(), 2]);
  expect(StyleSheet.flatten(page()!.props.style as ViewStyle)).toEqual({
    ...StyleSheet.absoluteFill,
    backgroundColor: tokens.colors.light.background,
  });
  expect(page()!.props.pointerEvents).toBe('none');

  // iOS is late: the sea falls all the same, on the page.
  await wait(COVERS_MS);
  await wait(200);
  expect([there(), page()]).toEqual([FALLING, expect.anything()]);
  await act(async () => opening().shown(false));
  expect([there(), page()]).toEqual([FALLING, null]);
});

test('shown before its answer, the review is what the sea falls on, in its time', async () => {
  await show();
  await touch();
  await wait(RISES);
  await wait(100);
  await act(async () => opening().shown(false));
  expect([there(), page()]).toEqual([COVERING, null]);

  await wait(COVERS_MS - 101);
  expect(there()).toEqual(COVERING);
  await wait(1);
  expect(there()).toEqual(FALLING);
});

test('when iOS never tells, the page goes with the sea', async () => {
  await show();
  await touch();
  for (const ms of [RISES, COVERS_MS, FALLS_MS]) {
    await wait(ms);
  }
  expect([there(), page()]).toEqual([NONE, null]);
});

test('what waits under it is told once that it falls, however it does, unless it was called off', async () => {
  const [surface, calledOff] = [jest.fn(), jest.fn()];
  await show();
  await touch();
  await wait(RISES);
  await act(async () => {
    opening().onFall(surface);
    opening().onFall(calledOff)();
  });
  await act(async () => opening().shown(false));
  await wait(COVERS_MS - 1);
  expect(surface).not.toHaveBeenCalled();
  await wait(1);
  expect(surface).toHaveBeenCalledTimes(1);
  await act(async () => opening().shown(true));
  await wait(FALLS_MS);
  expect([surface.mock.calls.length, calledOff.mock.calls.length]).toEqual([1, 0]);

  // Told that the review is there; what the former sea told is not told again.
  const next = jest.fn();
  await touch();
  await wait(RISES);
  await act(async () => void opening().onFall(next));
  await act(async () => opening().shown(true));
  expect([surface.mock.calls.length, next.mock.calls.length]).toEqual([1, 1]);
});

test('the clock keeps its colour while the sea rises and covers, whatever comes under it', async () => {
  await show(<StatusBarOver ground="dark" />);
  expect(clock()).toBe('light');
  await touch();
  await wait(RISES - 1);
  // The scene is left, and what comes tells its own.
  await screen.rerender(app(<StatusBarOver key="review" ground="light" />));
  expect([there(), clock()]).toEqual([RISING, 'light']);
  await wait(1);
  expect([there(), clock()]).toEqual([COVERING, 'light']);
  await wait(COVERS_MS);

  expect([there(), clock()]).toEqual([FALLING, 'dark']);
});

test('when nothing opens, it falls at once on what is there', async () => {
  go.mockImplementation((abandon) => abandon());
  await show();
  await touch();
  await wait(RISES);

  expect([there(), page(), touches()]).toEqual([FALLING, null, 'none']);
  expect(go).toHaveBeenCalledTimes(1);
  await wait(FALLS_MS);
  expect(there()).toEqual(NONE);
});

test('a second touch does nothing until it falls, then opens without a second sea', async () => {
  await show();
  // Twice before anything is drawn again.
  await act(async () => {
    const { onClick } = screen.getByTestId('button').props as { onClick: (event: object) => void };
    onClick({});
    onClick({});
  });
  expect([there(), go.mock.calls.length]).toEqual([RISING, 0]);
  await wait(100);
  await touch();
  await wait(RISES - 100);
  await touch();
  expect([there(), go.mock.calls.length]).toEqual([COVERING, 1]);

  await wait(COVERS_MS);
  await touch();
  expect([there(), go.mock.calls.length]).toEqual([FALLING, 2]);
  // The sea that was there ends in its own time.
  await wait(FALLS_MS);
  expect(there()).toEqual(NONE);

  await touch();
  expect([there(), go.mock.calls.length]).toEqual([RISING, 2]);
});

test('The sea takes the touches until it falls', async () => {
  await show();
  expect(touches()).toBeNull();

  await touch();
  // A view that React Native may not flatten, or the touches would go through it.
  expect([touches(), sea()!.props.collapsable]).toEqual(['auto', false]);
  await wait(RISES);
  expect(touches()).toBe('auto');
  // Shown before its answer: the sea still covers it.
  await act(async () => opening().shown(false));
  expect([there(), touches()]).toEqual([COVERING, 'auto']);
  await wait(COVERS_MS);
  expect([there(), touches()]).toEqual([FALLING, 'none']);
});

test('The sea keeps the touches until iOS shows the review', async () => {
  await show();
  await touch();
  await wait(RISES);
  await wait(COVERS_MS);
  await wait(200);
  // What a finger would reach is the screen that was left, under the page.
  expect([there(), page(), touches()]).toEqual([FALLING, expect.anything(), 'auto']);
  await act(async () => opening().shown(false));
  expect([there(), page(), touches()]).toEqual([FALLING, null, 'none']);

  // Never told, they are given back with the sea gone.
  await wait(FALLS_MS);
  await touch();
  for (const ms of [RISES, COVERS_MS, FALLS_MS - 1]) {
    await wait(ms);
  }
  expect([there(), touches()]).toEqual([FALLING, 'auto']);
  await wait(1);
  expect(sea()).toBeNull();
});

test('gone in any phase with what is around it, it leaves nothing to come', async () => {
  /** What waits once all is unmounted, what React does at once aside. */
  const left = async () => {
    await screen.unmount();
    await wait(1);
    return jest.getTimerCount();
  };
  await render(<Text>Aujourd&apos;hui</Text>);
  const withoutSea = await left();

  for (const passed of [100, RISES + 100, RISES + COVERS_MS + 100]) {
    await show();
    await touch();
    // One phase at a time: a timer starts with the drawing of its phase.
    await wait(Math.min(passed, RISES));
    await wait(Math.min(Math.max(passed - RISES, 0), COVERS_MS));
    await wait(Math.max(passed - RISES - COVERS_MS, 0));
    const before = go.mock.calls.length;

    expect(await left()).toBe(withoutSea);
    await wait(60_000);
    expect(go).toHaveBeenCalledTimes(before);
  }
});

test('no phase draws what is under the sea again', async () => {
  await show();
  const before = drawnWith.mock.calls.length;
  await touch();
  for (const ms of [RISES, COVERS_MS, FALLS_MS]) {
    await wait(ms);
  }

  expect([there(), drawnWith.mock.calls.length]).toEqual([NONE, before]);
});

test('its ways are those of the window as it was touched', async () => {
  await show();
  await touch();
  const top = () =>
    (screen.getByTestId('rising-sea-tide', hidden).props.style as { flat: () => object[] })
      .flat()
      .find((style) => 'height' in style);
  const before = top();
  await act(async () => Dimensions.set({ window: { ...window, width: 375, height: 667 } }));

  expect(before).toMatchObject({ height: 874 + 88 });
  expect(top()).toMatchObject({ height: 874 + 88 });
});

describe('Without movement, the review opens at once', () => {
  test.each(['reduceMotionChanged', 'screenReaderChanged'] as const)(
    'with %s on',
    async (setting) => {
      await show();
      await act(async () => tellSetting(setting, true));
      await touch();

      expect([there(), go.mock.calls.length]).toEqual([NONE, 1]);
      await wait(60_000);
      expect([there(), go.mock.calls.length]).toEqual([NONE, 1]);
    },
  );

  test('told at launch by iOS', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    await show();
    await touch();

    expect([there(), go.mock.calls.length]).toEqual([NONE, 1]);
  });

  test.each(['reduceMotionChanged', 'screenReaderChanged'] as const)(
    '%s turned on while the sea is up changes nothing to its end',
    async (setting) => {
      await show();
      await touch();
      await wait(100);
      await act(async () => tellSetting(setting, true));
      // A touch meanwhile opens nothing twice.
      await touch();
      await wait(RISES - 101);
      expect([there(), go.mock.calls.length]).toEqual([RISING, 0]);
      await wait(1);
      expect([there(), go.mock.calls.length]).toEqual([COVERING, 1]);
      await wait(COVERS_MS);
      await wait(FALLS_MS);
      expect([there(), go.mock.calls.length]).toEqual([NONE, 1]);
    },
  );
});

test('without a sea around, the review opens at once', async () => {
  await render(<Today />);
  await touch();

  expect(go).toHaveBeenCalledTimes(1);
  expect(opening().covers()).toBe(false);
  opening().shown(true);
});
