// The mascot looks over an edge and stays there (living-fiche design D8, fiche-end design D5), on the real
// engine of Reanimated. jest plays no CSS animation: of what lasts, the movement the engine is given is read.
import { act, render, screen } from '@testing-library/react-native';

import { drawnStyle, givenAnimation, swingAt } from '@/testing/motion';
import { resetSettings } from '@/testing/settings';
import { PEEK, PEEK_JUMP_MS, PEEK_UNDER_MS, peekOf, type PeekPlace } from '@/ui/motion/movements';
import tokens from '@/ui/theme/tokens.json';

import { MascotPeek } from './MascotPeek';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };

beforeEach(() => {
  resetSettings();
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

const peek = (place: PeekPlace, moves = true) => (
  <MascotPeek bottom={88} middle={300} sunk={26} place={place} moves={moves} />
);
const mover = () => screen.getByTestId('mascot-peeking', hidden);
/** How much of the mascot is over the edge, in points; under 0, it is below it. */
const above = () => PEEK.frame - Number(drawnStyle(mover()).transform![0]!.translateY);
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const bubbles = () => screen.queryAllByTestId('peek-bubbles', hidden);

describe('where it is', () => {
  const total = (place: PeekPlace) =>
    peekOf(place).reduce((sum, { wait, takes }) => sum + wait + takes, 0);

  test('it comes up whole, looks around, then sinks to its eyes in less than three seconds', () => {
    expect(PEEK).toEqual({ frame: 104, whole: 80, eyes: 41 });
    expect(peekOf('greets').map(({ above: height }) => height)).toEqual([80, 76, 41]);
    expect(peekOf('greets').at(-1)).toMatchObject({ lean: 0 });
    expect(total('greets')).toBeLessThan(3_000);
  });

  test('it comes back to its eyes, and goes under, in one step', () => {
    // Once the ink it comes from behind is there.
    expect(peekOf('watches')).toMatchObject([{ above: 41, lean: 0, wait: 260 }]);
    const [goes, ...more] = peekOf('under', 26);
    expect(more).toEqual([]);
    // Lower than where it is cut, and before what hides it leaves.
    expect(goes!.above).toBeLessThan(-26);
    expect(goes!.takes).toBe(PEEK_UNDER_MS);
    expect(PEEK_UNDER_MS).toBeLessThan(300);
  });

  test('its jump lasts 600 ms, and stays in its frame', () => {
    expect(PEEK_JUMP_MS).toBe(600);
    expect(total('jumps')).toBe(600);
    const heights = peekOf('jumps').map(({ above: height }) => height);
    expect(Math.max(...heights)).toBeGreaterThan(PEEK.whole);
    expect(Math.max(...heights)).toBeLessThanOrEqual(PEEK.frame);
    expect(heights.at(-1)).toBe(PEEK.eyes);
  });
});

test('it greets, watches, goes under and comes back without rising higher', async () => {
  await render(peek('greets'));
  // It is cut 26 points under the edge, at 88: behind what it looks over, and in the middle of it.
  expect(drawnStyle(screen.getByTestId('mascot-peek', hidden))).toMatchObject({
    bottom: 88 - 26,
    height: 104 + 26,
    left: 300 - 60,
    width: 120,
  });
  expect(drawnStyle(screen.getByTestId('mascot-peek-frame', hidden))).toMatchObject({
    height: 104 + 26,
    overflow: 'hidden',
  });
  // Nothing is seen if nothing plays.
  expect(above()).toBeLessThan(-26);
  await advance(1_000);
  expect(above()).toBeCloseTo(80, 0);
  await advance(2_000);
  expect(above()).toBeCloseTo(41, 5);

  await screen.rerender(peek('under'));
  await advance(1_000);
  expect(above()).toBeLessThan(-26);
  await screen.rerender(peek('watches'));
  const heights: number[] = [];
  for (let ms = 0; ms < 1_000; ms += 50) {
    await advance(50);
    heights.push(above());
  }
  expect(Math.max(...heights)).toBeCloseTo(41, 5);
});

test('called back on its way, it goes from where it is', async () => {
  await render(peek('greets'));
  await advance(700);
  const seen = above();
  expect(seen).toBeGreaterThan(41);
  await screen.rerender(peek('under'));
  await advance(16);
  expect(above()).toBeLessThanOrEqual(seen);
  expect(above()).toBeGreaterThan(seen - 20);
});

test('what it looks over may change height under it: it does not greet again', async () => {
  await render(peek('greets'));
  await advance(3_000);
  await screen.rerender(
    <MascotPeek bottom={96} middle={300} sunk={30} place="greets" moves={true} />,
  );
  for (let ms = 0; ms < 1_500; ms += 50) {
    await advance(50);
    expect(above()).toBeCloseTo(41, 5);
  }
});

test('it bobs by four points while it may move, and is back at its place by itself', async () => {
  await render(peek('watches'));
  const bob = givenAnimation(screen.getByTestId('mascot-bobbing', hidden))!;
  expect(bob.animationName).toEqual({
    from: { transform: [{ translateY: 0 }, { rotate: '0deg' }] },
    to: { transform: [{ translateY: 4 }, { rotate: '-2deg' }] },
  });
  expect(2 * Number(bob.animationDuration)).toBe(4_200);
  expect(swingAt(bob, 59_000)).toBe(0);
  expect(Number(bob.animationIterationCount) * Number(bob.animationDuration)).toBeLessThan(60_000);

  await screen.rerender(peek('watches', false));
  expect(givenAnimation(screen.getByTestId('mascot-bobbing', hidden))).toBeNull();
});

test('its eye blinks every 4.6 s while it may move; its body is still', async () => {
  await render(peek('watches'));
  const closed = () => drawnStyle(screen.getByTestId('mascot-eyelid', hidden)).opacity === 1;
  const seen: number[] = [];
  for (let ms = 100; ms <= 10_000; ms += 100) {
    await advance(100);
    if (closed()) {
      seen.push(ms);
    }
  }
  expect(seen).toEqual([4_600, 4_700, 9_200, 9_300]);

  for (const part of ['mascot-body', 'mascot-strip']) {
    for (const view of screen.queryAllByTestId(part, hidden)) {
      expect(givenAnimation(view)).toBeNull();
    }
  }
  await screen.rerender(peek('watches', false));
  await advance(4_650);
  expect(closed()).toBe(false);
});

test('it jumps with bubbles, in the ink of the page', async () => {
  await render(peek('watches'));
  await advance(1_000);
  expect(bubbles()).toEqual([]);
  await screen.rerender(peek('jumps'));
  await advance(250);
  expect(above()).toBeGreaterThan(80);
  expect(bubbles()).toHaveLength(3);
  for (const group of bubbles()) {
    expect(givenAnimation(group)).not.toBeNull();
    expect(group.children).toHaveLength(3);
    expect(drawnStyle(group.children[0] as typeof group)).toMatchObject({
      borderColor: tokens.colors.light.accent,
    });
  }
  // Out of what cuts the mascot at the edge.
  const frame = screen.getByTestId('mascot-peek-frame', hidden);
  expect(frame.queryAll(({ props }) => props.testID === 'peek-bubbles')).toEqual([]);
  await advance(400);
  expect(above()).toBeCloseTo(41, 5);
});

test('nobody meets it', async () => {
  await render(peek('watches'));
  expect(screen.queryByTestId('mascot-peek')).toBeNull();
  expect(screen.getByTestId('mascot-peek', hidden).props.pointerEvents).toBe('none');
});
