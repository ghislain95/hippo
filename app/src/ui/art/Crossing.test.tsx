// The mascot that dives across the ink of a hundredth item (hundredth-item design D10), on the real engine
// of Reanimated. jest plays no CSS animation: what is checked is the movement the engine is given.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
import { resetSettings, tellSetting } from '@/testing/settings';
import { crossingAt, crossOf, movements, TILT, tiltOf, whenOf } from '@/ui/motion/movements';

import { Crossing } from './Crossing';
import { mascotPoses } from './mascotPoses';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
/** An iPhone 18 Pro. */
const PHONE = { width: 402, height: 874 };
const setWindow = (size: { width: number; height: number; fontScale?: number }) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale: 1, ...size } }));

type Host = ReturnType<typeof screen.getByTestId>;
type Keyframes = Record<string, { transform: Record<string, number>[]; opacity?: number }>;

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const crossing = () => screen.queryByTestId('crossing', hidden);
const part = (name: 'way' | 'tilt') => screen.getByTestId(`crossing-${name}`, hidden);
const bubbles = () => screen.queryAllByTestId('crossing-bubbles', hidden);
/** What is drawn of each mascot there is. */
const mascots = () =>
  screen.queryAllByTestId('mascot-drawing', hidden).map(({ props }) => props.source as unknown);
const styleOf = (view: Host) => StyleSheet.flatten(view.props.style) as Record<string, unknown>;
const keyframes = (view: Host) => givenAnimation(view)!.animationName as Keyframes;
/** Every view that moves by itself. */
const moving = () =>
  crossing() === null
    ? []
    : [
        ...(givenAnimation(crossing()!) === null ? [] : [crossing()!]),
        ...crossing()!.queryAll((view) => givenAnimation(view) !== null),
      ];

/** The mascot, as large as it is drawn, in points. */
const HEIGHT = 190;
const { box } = mascotPoses.diving;
const WIDTH = (box.width * HEIGHT) / box.height;

beforeEach(async () => {
  jest.useFakeTimers();
  resetSettings();
  await setWindow(PHONE);
});
afterEach(async () => {
  jest.useRealTimers();
  await act(async () => Dimensions.set({ window }));
});

/** How far aside and up from its middle the mascot goes, so leaned. */
function reachOf(tilt: string): [aside: number, up: number] {
  const angle = (Math.abs(Number.parseFloat(tilt)) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [(WIDTH * cos + HEIGHT * sin) / 2, (WIDTH * sin + HEIGHT * cos) / 2];
}

test('one mascot dives across, from beyond the left edge to beyond the right one, going up', async () => {
  // The smallest iPhone, an iPhone 18 Pro, the widest one, one that folds.
  for (const [width, height] of [
    [375, 667],
    [402, 874],
    [440, 956],
    [800, 900],
  ] as const) {
    await setWindow({ width, height });
    await render(<Crossing />);

    // On the ink, which is dark in the light theme too.
    expect(mascots()).toEqual([mascotPoses.diving.images.dark]);
    expect(givenAnimation(part('way'))).toMatchObject(crossOf(width));
    expect(givenAnimation(part('tilt'))).toMatchObject(tiltOf());
    const { from, to } = keyframes(part('way'));
    const [start, end] = [from!, to!].map(({ transform }) => width / 2 + transform[0]!.translateX!);
    expect(start! + reachOf(TILT.comes)[0]).toBeLessThanOrEqual(0);
    expect(end! - reachOf(TILT.goes)[0]).toBeGreaterThanOrEqual(width);
    // Halfway, whole in the window, over the text that starts at 58 % of it.
    const middle = Number(styleOf(crossing()!).top) + HEIGHT / 2;
    const [, up] = reachOf(TILT.halfway);
    expect(middle - up).toBeGreaterThan(0);
    expect(middle + up).toBeLessThan(0.58 * height);
    await screen.unmount();
  }
});

test('nothing of it is seen before the engine plays it', async () => {
  await render(<Crossing />);

  const { translateX, translateY } = crossingAt(PHONE.width, 0);
  expect(drawnStyle(part('way')).transform).toEqual([{ translateX }, { translateY }]);
  expect(bubbles().map((group) => drawnStyle(group).opacity)).toEqual(Array(6).fill(0));
});

test('it leaves bubbles behind its tail, which rise, and are gone with it', async () => {
  await render(<Crossing />);

  expect(bubbles()).toHaveLength(6);
  const [startX, endX] = [0, 1].map((at) => crossingAt(PHONE.width, at).translateX);
  const waits = bubbles().map((group) => {
    expect(group.children).toHaveLength(3);
    const { left, top } = styleOf(group) as { left: number; top: number };
    // In the window, on the way itself.
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(PHONE.width);
    const passed = (left - PHONE.width / 2 - startX!) / (endX! - startX!);
    expect(top - HEIGHT / 2).toBeCloseTo(crossingAt(PHONE.width, passed).translateY);

    const { animationDelay } = givenAnimation(group)!;
    const out = Number(animationDelay);
    // The middle of the mascot has passed there, and its tail has not left yet.
    expect(out).toBeGreaterThan(whenOf('crossing', passed));
    const further = crossingAt(PHONE.width, passed + 0.12).translateX;
    expect(out).toBeCloseTo(whenOf('crossing', passed + 0.12));
    expect(further - (left - PHONE.width / 2)).toBeLessThan(WIDTH / 2);

    const { from, to } = keyframes(group);
    expect([from!.opacity, to!.opacity]).toEqual([0, 0]);
    expect(to!.transform[1]).toEqual({ translateY: -90 });
    expect(out + movements.bubble.duration).toBeLessThanOrEqual(movements.crossing.duration);
    return out;
  });
  expect(waits).toEqual(waits.toSorted((a, b) => a - b));
});

test('little moves over the ink, then nothing is left, whatever was played', async () => {
  await render(<Crossing />);

  // Its way, its tilt, the ten strips of its body, six groups of bubbles.
  expect(moving()).toHaveLength(18);
  await wait(movements.crossing.duration - 1);
  expect(moving()).toHaveLength(18);
  await wait(1);
  expect(crossing()).toBeNull();
  await wait(60_000);
  expect(crossing()).toBeNull();
});

test('drawn again on its way, it goes on', async () => {
  const { rerender } = await render(<Crossing />);
  const given = [part('way'), part('tilt'), ...bubbles()].map(
    (view) => givenAnimation(view)!.animationName,
  );
  await wait(500);
  await rerender(<Crossing />);

  // The very same: Reanimated plays another one from its start.
  [part('way'), part('tilt'), ...bubbles()].forEach((view, index) =>
    expect(givenAnimation(view)!.animationName).toBe(given[index]),
  );
});

test('with reduced motion it is still, in the middle, without bubbles, and stays', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await render(<Crossing />);

  for (const later of [0, movements.crossing.duration, 60_000]) {
    await wait(later);
    expect([moving().length, bubbles().length]).toEqual([0, 0]);
    expect(mascots()).toHaveLength(1);
    // At its place, which is the middle of its way.
    expect(crossing()!.children).toHaveLength(1);
    const still = styleOf(screen.getByTestId('crossing-still', hidden));
    expect(still).toEqual({ transform: [{ rotate: TILT.halfway }] });
  }
  // The end of the setting does not send it off.
  await act(async () => tellSetting('reduceMotionChanged', false));
  await wait(movements.crossing.duration);
  expect([moving().length, mascots().length]).toEqual([0, 1]);
});

test('at the accessibility text sizes the text comes alone', async () => {
  for (const reduced of [false, true]) {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
    await setWindow({ ...PHONE, fontScale: 1.786 });
    await render(<Crossing />);

    expect(crossing()).toBeNull();
    expect(mascots()).toEqual([]);
    await screen.unmount();
  }
});

test('VoiceOver never meets it, and it takes no touch', async () => {
  await render(<Crossing />);

  expect(screen.queryByTestId(/^(crossing|mascot)/)).toBeNull();
  expect(crossing()!.props.pointerEvents).toBe('none');
});
