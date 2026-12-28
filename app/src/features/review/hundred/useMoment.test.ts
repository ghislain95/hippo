// When the moment of a hundredth item is where (hundredth-item design D7), by a fake clock. What is drawn
// of it is proven on the bricks, and on the screen.
import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';

import { resetSettings, tellSetting } from '@/testing/settings';
import { movements } from '@/ui/motion/movements';

import { RISES_MS } from '../end/useNightfall';
import { THERE_MS, useMoment } from './useMoment';

const [FLOODS, LEAVES, FADES] = [
  movements.flood.duration,
  movements.sheet.duration,
  movements.fade.duration,
];

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AppState, 'addEventListener');
  jest.replaceProperty(AppState, 'currentState', 'active');
  resetSettings();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const appBecomes = (state: AppStateStatus) =>
  act(async () => {
    jest.replaceProperty(AppState, 'currentState', state);
    jest
      .mocked(AppState.addEventListener)
      .mock.calls.forEach(([type, listener]) => type === 'change' && listener(state));
  });
const turn = (setting: Parameters<typeof tellSetting>[0], on: boolean) =>
  act(async () => tellSetting(setting, on));

/** The screen of a review, before any moment; it `closes` when it is told to, but under another screen. */
async function follow({ closes = true } = {}) {
  const over = jest.fn((uncover: () => void) => (closes ? undefined : uncover()));
  const { result } = await renderHook(() => useMoment(over));
  return {
    phase: () => result.current.moment?.phase ?? null,
    hundred: () => result.current.moment?.hundred,
    /** What the ink hides: the clock, then all of the review. */
    inked: () => [result.current.clockOnInk, result.current.covered],
    start: (hundred: number) => act(async () => result.current.start(hundred)),
    touch: () => act(async () => result.current.touch()),
    stay: () => act(async () => result.current.stay()),
    /** How many times the review was told to close. */
    closed: () => over.mock.calls.length,
  };
}

/** A review whose moment has just started, or is already there. */
async function begin(at: 'floods' | 'there' | 'leaves' = 'floods') {
  const moment = await follow();
  await moment.start(100);
  if (at !== 'floods') {
    await wait(FLOODS);
  }
  if (at === 'leaves') {
    await moment.touch();
  }
  expect(moment.phase()).toBe(at);
  return moment;
}

test('the ink floods, says the hundred, then leaves, and the review closes, once', async () => {
  const moment = await follow();
  expect([moment.phase(), moment.closed()]).toEqual([null, 0]);

  await moment.start(300);
  for (const [phase, lasts] of [
    ['floods', FLOODS],
    ['there', THERE_MS],
    ['leaves', LEAVES],
  ] as const) {
    expect([moment.phase(), moment.hundred()]).toEqual([phase, 300]);
    await wait(lasts - 1);
    expect([moment.phase(), moment.closed()]).toEqual([phase, 0]);
    await wait(1);
  }
  expect([moment.phase(), moment.closed()]).toEqual([null, 1]);

  // About five seconds in all, and nothing more comes.
  expect(FLOODS + THERE_MS + LEAVES).toBe(5_140);
  await wait(60_000);
  expect([moment.phase(), moment.closed()]).toEqual([null, 1]);
});

test('the review is told to close in the drawing without the moment, never before', async () => {
  const drawn: (string | null)[] = [];
  const atClosing: (string | null | undefined)[] = [];
  const { result } = await renderHook(() => {
    const moment = useMoment(() => atClosing.push(drawn.at(-1)));
    drawn.push(moment.moment?.phase ?? null);
    return moment;
  });
  await act(async () => result.current.start(100));
  for (const lasts of [FLOODS, THERE_MS, LEAVES]) {
    await wait(lasts);
  }

  expect(drawn.filter((phase, index) => phase !== drawn[index - 1])).toEqual([
    null,
    'floods',
    'there',
    'leaves',
    null,
  ]);
  expect(atClosing).toEqual([null]);
});

test('A second tap on Terminer la revue does not close the moment', async () => {
  const moment = await begin('floods');
  for (const later of [0, 300, FLOODS - 301]) {
    await wait(later);
    await moment.touch();
    expect(moment.phase()).toBe('floods');
  }
  await wait(1);

  expect(moment.phase()).toBe('there');
  await wait(THERE_MS - 1);
  expect(moment.phase()).toBe('there');
});

test('once the ink is in place, a touch sends all away, and others change nothing', async () => {
  const moment = await begin('there');
  await wait(200);

  await moment.touch();
  expect([moment.phase(), moment.closed()]).toEqual(['leaves', 0]);
  await wait(200);
  await moment.touch();
  await wait(LEAVES - 201);
  expect([moment.phase(), moment.closed()]).toEqual(['leaves', 0]);
  await wait(1);
  expect([moment.phase(), moment.closed()]).toEqual([null, 1]);
  await moment.touch();
  expect([moment.phase(), moment.closed()]).toEqual([null, 1]);
});

test.each([
  ['floods', FLOODS],
  ['there', THERE_MS],
  ['leaves', LEAVES],
] as const)(
  'put aside while it %s, the moment waits, then takes its time again',
  async (phase, lasts) => {
    // iOS covers the app, then suspends it; or covers it only, as its control centre does.
    for (const away of [['inactive', 'background'], ['inactive']] as const) {
      const moment = await begin(phase);
      await wait(lasts - 10);
      for (const state of away) {
        await appBecomes(state);
      }
      await wait(60_000);
      expect([moment.phase(), moment.closed()]).toEqual([phase, 0]);

      await appBecomes('active');
      await wait(lasts - 1);
      expect([moment.phase(), moment.closed()]).toEqual([phase, 0]);
      await wait(1);
      expect(moment.phase()).not.toBe(phase);
    }
  },
);

test('an answer that comes while the app is away waits for it', async () => {
  const moment = await follow();
  await appBecomes('background');
  await moment.start(100);
  await wait(60_000);
  expect(moment.phase()).toBe('floods');

  await appBecomes('active');
  await wait(FLOODS);
  expect(moment.phase()).toBe('there');
});

test('with reduced motion it takes no touch at first either, and leaves in a fade', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  const moment = await follow();
  await turn('reduceMotionChanged', true);
  await moment.start(100);

  await wait(RISES_MS - 1);
  await moment.touch();
  expect(moment.phase()).toBe('floods');
  await wait(1);
  // It lasts as long: its words take as long to read.
  await wait(THERE_MS - 1);
  expect(moment.phase()).toBe('there');
  await wait(1);
  expect(moment.phase()).toBe('leaves');
  await wait(FADES);
  expect([moment.phase(), moment.closed()]).toEqual([null, 1]);
});

test('with VoiceOver it is there at once, and stays until it is closed', async () => {
  const moment = await follow();
  await turn('screenReaderChanged', true);
  await moment.start(100);
  expect(moment.phase()).toBe('there');

  await wait(60_000);
  expect([moment.phase(), moment.closed()]).toEqual(['there', 0]);
  await moment.touch();
  expect(moment.phase()).toBe('leaves');
  await wait(LEAVES);
  expect([moment.phase(), moment.closed()]).toEqual([null, 1]);
});

test('VoiceOver turned on, then off, while the moment is shown is followed', async () => {
  const flooding = await begin('floods');
  await turn('screenReaderChanged', true);
  expect(flooding.phase()).toBe('there');
  await wait(60_000);
  expect(flooding.phase()).toBe('there');

  await turn('screenReaderChanged', false);
  // Nothing goes back: its time starts, that is all.
  expect(flooding.phase()).toBe('there');
  await wait(THERE_MS);
  expect(flooding.phase()).toBe('leaves');
});

test('a text taller than the screen has no time, and a touch closes it', async () => {
  for (const known of ['floods', 'there'] as const) {
    const moment = await begin(known);
    await moment.stay();
    expect(moment.phase()).toBe(known);
    await wait(FLOODS);

    await wait(60_000);
    expect([moment.phase(), moment.closed()]).toEqual(['there', 0]);
    await moment.touch();
    await wait(LEAVES);
    expect([moment.phase(), moment.closed()]).toEqual([null, 1]);

    // It is over: the next one has its own time.
    await moment.stay();
    expect(moment.phase()).toBeNull();
    await moment.start(200);
    await wait(FLOODS);
    await wait(THERE_MS);
    expect(moment.phase()).toBe('leaves');
  }
});

test('a review completed again later has a moment of its own', async () => {
  const moment = await begin('leaves');
  await wait(LEAVES);
  expect(moment.closed()).toBe(1);

  await moment.start(200);
  expect([moment.phase(), moment.hundred()]).toEqual(['floods', 200]);
  await wait(FLOODS);
  await moment.touch();
  await wait(LEAVES);
  expect([moment.phase(), moment.closed()]).toEqual([null, 2]);
});

test('the ink stays on a review that closes, until it is gone', async () => {
  const moment = await follow();
  expect(moment.inked()).toEqual([false, false]);
  await moment.start(100);
  expect([moment.phase(), moment.inked()]).toEqual(['floods', [false, false]]);
  for (const [lasts, phase] of [
    [FLOODS, 'there'],
    [THERE_MS, 'leaves'],
    [LEAVES, null],
    [60_000, null],
  ] as const) {
    await wait(lasts);
    expect([moment.phase(), moment.inked()]).toEqual([phase, [true, true]]);
  }
  expect(moment.closed()).toBe(1);
});

test('with reduced motion the ink is under the clock from the start, and lets the review be seen as it fades in', async () => {
  const moment = await follow();
  await turn('reduceMotionChanged', true);
  expect(moment.inked()).toEqual([false, false]);
  await moment.start(100);
  expect([moment.phase(), moment.inked()]).toEqual(['floods', [true, false]]);
  await wait(RISES_MS);
  expect([moment.phase(), moment.inked()]).toEqual(['there', [true, true]]);
});

test('a review that does not close is found again without its ink, and can have another moment', async () => {
  const moment = await follow({ closes: false });
  for (const hundred of [100, 200]) {
    await moment.start(hundred);
    for (const lasts of [FLOODS, THERE_MS, LEAVES]) {
      await wait(lasts);
    }
    expect([moment.phase(), moment.inked()]).toEqual([null, [false, false]]);
    expect(moment.closed()).toBe(hundred / 100);
  }
});
