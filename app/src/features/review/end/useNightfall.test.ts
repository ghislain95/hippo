import { act, renderHook } from '@testing-library/react-native';

import { movements, whenOf } from '@/ui/motion/movements';

import { RISES_MS, useNightfall, type Nightfall } from './useNightfall';

const [PAGE, BAR] = [200, 270];

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Time enough for any way, React drawing in between. */
const waitForTheEnd = async () => {
  for (let step = 0; step < 8; step += 1) {
    await wait(1_000);
  }
};

/** The night of a review, on its cards or at its end, and what it tells. */
async function follow(atEnd: boolean, { still = false, spoken = false } = {}) {
  const { result, rerender } = await renderHook(
    (props: { atEnd: boolean }) =>
      useNightfall(props.atEnd, { page: PAGE, bar: BAR, still, spoken }),
    { initialProps: { atEnd } },
  );
  return {
    /** What is true of it now. */
    is: () =>
      (Object.keys(result.current) as (keyof Nightfall)[]).filter((key) => result.current[key]),
    to: (next: boolean) => act(async () => rerender({ atEnd: next })),
  };
}

const THERE = ['drawn', 'up', 'there', 'overPage', 'overBar'];

test('it waits for the card to land, rises, and each line of the top turns as its edge passes', async () => {
  const night = await follow(false);
  expect(night.is()).toEqual([]);

  await night.to(true);
  expect(night.is()).toEqual(['drawn', 'reached']);
  await wait(RISES_MS - 1);
  expect(night.is()).toEqual(['drawn', 'reached']);
  await wait(1);
  expect(night.is()).toEqual(['drawn', 'up', 'reached']);
  await wait(PAGE);
  expect(night.is()).toEqual(['drawn', 'up', 'overPage', 'reached']);
  await wait(BAR - PAGE);
  expect(night.is()).toEqual(['drawn', 'up', 'overPage', 'overBar', 'reached']);
  await wait(movements.tide.duration - BAR - 1);
  expect(night.is()).not.toContain('there');
  await wait(1);
  expect(night.is()).toEqual([...THERE, 'reached']);
});

test('called back at any time, it goes down, then is taken away', async () => {
  // Under the edge of the screen, there is nothing to take down.
  const early = await follow(false);
  await early.to(true);
  await wait(RISES_MS - 20);
  await early.to(false);
  expect(early.is()).toEqual(['reached']);
  await waitForTheEnd();
  expect(early.is()).toEqual(['reached']);

  for (const steps of [
    [RISES_MS, 40],
    [RISES_MS, PAGE, 10],
    [RISES_MS, PAGE, BAR, 1_000],
  ]) {
    const night = await follow(false);
    await night.to(true);
    for (const step of steps) {
      await wait(step);
    }
    expect(night.is()).toContain('up');
    await night.to(false);
    expect(night.is()).toEqual(['drawn', 'falls', 'reached']);
    await wait(movements.sheet.duration);
    expect(night.is()).toEqual(['reached']);
  }
});

test('called back, then passed again before it is down, it rises again', async () => {
  const night = await follow(false);
  await night.to(true);
  await waitForTheEnd();
  await night.to(false);
  await wait(100);
  await night.to(true);
  expect(night.is()).toEqual(['drawn', 'reached']);
  await waitForTheEnd();
  expect(night.is()).toEqual([...THERE, 'reached']);
});

test('opened at its end, or still, it is there at once and goes at once', async () => {
  const opened = await follow(true);
  expect(opened.is()).toEqual(THERE);

  const still = await follow(false, { still: true });
  await still.to(true);
  // At its place, but a second tap on the button of the last card goes through it.
  const untouched = THERE.filter((key) => key !== 'there');
  expect(still.is()).toEqual([...untouched, 'reached']);
  await wait(RISES_MS - 1);
  expect(still.is()).toEqual([...untouched, 'reached']);
  await wait(1);
  expect(still.is()).toEqual([...THERE, 'reached']);
  await still.to(false);
  expect(still.is()).toEqual(['reached']);

  // VoiceOver goes to it at once.
  const spoken = await follow(false, { still: true, spoken: true });
  await spoken.to(true);
  expect(spoken.is()).toEqual([...THERE, 'reached']);
});

test('its edge is at a line when the movement says so', () => {
  // On a window of 874 points: 208, 94 and 30 points from its top, read on the curve apart.
  const at = [208, 94, 30].map((y) => whenOf('tide', 1 - y / 874));
  [184, 270, 415].forEach((ms, index) => expect(Math.abs(at[index]! - ms)).toBeLessThan(2));
  expect([whenOf('tide', 0), whenOf('tide', 1)].map(Math.round)).toEqual([0, 760]);
});
