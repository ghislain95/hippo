// The sea that rises over the whole screen (rising-sea design D8, D9), on the real engine of Reanimated.
// jest plays no CSS animation: what is checked is the movement the engine is given, and what is there
// without it.
import { act, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { givenAnimation } from '@/testing/motion';
import { archOf, ebbOf, movements, sailAt, sailOf, tideOf, whenOf } from '@/ui/motion/movements';

import { mascotPoses } from './mascotPoses';
import { RisingSea, type SeaPhase } from './RisingSea';
import { EDITION_SEA } from './water';
import { WAVE, waveUnit } from './Wave';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
/** An iPhone 18 Pro. */
const PHONE = { width: 402, height: 874 };
type Size = typeof PHONE;

type Host = ReturnType<typeof screen.getByTestId>;
type Keyframes = Record<string, { transform: Record<string, number | string>[] }>;

const setWindow = (size: Size & { fontScale?: number }) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale: 1, ...size } }));
const part = (name: string) => screen.getByTestId(`rising-sea${name}`, hidden);
const wave = (sea: string) => screen.getByTestId(`rising-${sea}`, hidden);
const bubbles = () => screen.queryAllByTestId('rising-sea-bubbles', hidden);
const styleOf = (view: Host) => StyleSheet.flatten(view.props.style) as Record<string, unknown>;
const keyframes = (view: Host) => givenAnimation(view)!.animationName as Keyframes;
/** Every view that moves by itself. */
const moving = () =>
  [part(''), ...part('').queryAll(() => true)].filter((view) => givenAnimation(view) !== null);

/** The sea of a morning, in this phase of its way. */
const sea = (phase: SeaPhase, size: Size = PHONE) => (
  <RisingSea look={EDITION_SEA.light} phase={phase} window={size} />
);

/** How far down its own place each part starts, in points: that of the block, then of its waves. */
const topOf = (name: 'far' | 'middle' | 'near') =>
  Number(styleOf(part('-tide')).top) + Number(styleOf(wave(name).parent as Host).top);

beforeEach(() => setWindow(PHONE));
afterEach(() => act(async () => Dimensions.set({ window })));

test('The sea covers the smallest and the largest screens', async () => {
  for (const [width, height] of [
    [375, 667],
    [440, 956],
    [1_024, 1_366],
  ] as const) {
    await setWindow({ width, height, fontScale: 3.12 });
    await render(sea('covers', { width, height }));

    const unit = waveUnit({ width });
    /** The hollows of a wave, its ink included. */
    const hollow = (WAVE.line + 12) * unit;
    const [far, middle, near] = [topOf('far'), topOf('middle'), topOf('near')];
    // One behind the other, the front one lower: the furthest is out of the screen, and the clock is
    // over the near one alone.
    expect(far + hollow).toBeLessThan(0);
    expect([far, middle, near]).toEqual([far, middle, near].toSorted((a, b) => a - b));
    expect(near + hollow).toBeCloseTo(0);

    // Water down to the bottom of the screen, then all of it under that.
    const { height: tall, top } = styleOf(part('-tide'));
    expect(Number(top) + Number(tall)).toBeGreaterThanOrEqual(height);
    const down = keyframes(part('-tide')).from!.transform[0]!.translateY as number;
    expect(Number(top) + down).toBeGreaterThan(height);
    await screen.unmount();

    await render(sea('falls', { width, height }));
    expect(keyframes(part('')).to!.transform[0]!.translateY).toBe(down);
    await screen.unmount();
  }
});

test('it rises from under the screen, stays, then goes down, each way in a view of its own', async () => {
  const { rerender } = await render(sea('rises'));
  // As high as the screen, over its waves, and a little under it at first.
  const way = 874 + 88 + 4;

  // Under the screen before the engine plays: nothing flashes.
  expect(styleOf(part('-tide')).transform).toEqual([{ translateY: way }]);
  expect(givenAnimation(part('-tide'))).toMatchObject(tideOf(way));
  expect(givenAnimation(part(''))).toBeNull();

  await rerender(sea('covers'));
  // At its place, whatever was played, and its last points go on.
  expect(styleOf(part('-tide')).transform).toEqual([{ translateY: 0 }]);
  expect(givenAnimation(part('-tide'))).toMatchObject(tideOf(way));
  expect(givenAnimation(part(''))).toBeNull();

  await rerender(sea('falls'));
  expect(givenAnimation(part('-tide'))).toMatchObject(tideOf(way));
  expect(givenAnimation(part(''))).toMatchObject(ebbOf(way));
});

test('its three waves have the colours it is given, and drift', async () => {
  const { look } = sea('rises').props as { look: (typeof EDITION_SEA)['light'] };
  await render(sea('rises'));

  for (const name of ['far', 'middle', 'near'] as const) {
    expect(styleOf(screen.getByTestId(`rising-${name}-depth`, hidden)).backgroundColor).toBe(
      look.sea[name],
    );
    expect(givenAnimation(screen.getByTestId(`rising-${name}-drift`, hidden))).toMatchObject({
      animationPlayState: 'running',
    });
  }
});

test('a phase gives the engine nothing to play again', async () => {
  const { rerender } = await render(sea('rises'));
  const given = () =>
    ['-tide', '-sail', '-arch']
      .map((name) => part(name))
      .concat(bubbles())
      .map((view) => givenAnimation(view)!.animationName);
  const before = given();

  for (const phase of ['rises', 'covers', 'falls'] as const) {
    await rerender(sea(phase));
    // The very same: Reanimated plays another one from its start.
    given().forEach((animation, index) => expect(animation).toBe(before[index]));
  }
  const falling = givenAnimation(part(''))!.animationName;
  await rerender(sea('falls'));
  expect(givenAnimation(part(''))!.animationName).toBe(falling);
});

/** The mascot, as large as it is drawn, in points. */
const HEIGHT = 120;
const { box } = mascotPoses.diving;
const WIDTH = (box.width * HEIGHT) / box.height;

/** How far aside from its middle the mascot goes, so leaned. */
function reachOf(lean: unknown): number {
  const angle = (Math.abs(Number.parseFloat(String(lean))) * Math.PI) / 180;
  return (WIDTH * Math.cos(angle) + HEIGHT * Math.sin(angle)) / 2;
}

test('The mascot dives across the sea, once', async () => {
  for (const [width, height] of [
    [375, 667],
    [402, 874],
    [440, 956],
  ] as const) {
    // At the largest text size too: nothing is written there.
    await setWindow({ width, height, fontScale: 3.12 });
    await render(sea('rises', { width, height }));

    const drawings = screen.queryAllByTestId('mascot-drawing', hidden);
    // On the water, which is dark in the light theme too.
    expect(drawings.map(({ props }) => props.source as unknown)).toEqual([
      mascotPoses.diving.images.dark,
    ]);
    expect(givenAnimation(part('-sail'))).toMatchObject(sailOf(width));
    expect(givenAnimation(part('-arch'))).toMatchObject(archOf());

    const [{ from, to }, arch] = [keyframes(part('-sail')), keyframes(part('-arch'))];
    const middleOf = (step: Keyframes[string]) =>
      width / 2 + (step.transform[0]!.translateX as number);
    expect(middleOf(from!) + reachOf(arch.from!.transform[1]!.rotate)).toBeLessThanOrEqual(0);
    expect(middleOf(to!) - reachOf(arch.to!.transform[1]!.rotate)).toBeGreaterThanOrEqual(width);
    // Beyond the edge before the engine plays: nothing of it is seen.
    expect(styleOf(part('-sail')).transform).toEqual(from!.transform);

    // Over the water, in front of the near wave, and whole in the screen at the top of its arc.
    const [place, tide] = [styleOf(part('-dive')), styleOf(part('-tide'))];
    const top = Number(tide.top) + Number(place.top);
    expect(top).toBeCloseTo(0.38 * height);
    expect(top + (arch['50%']!.transform[0]!.translateY as number)).toBeGreaterThan(0);
    expect(part('-tide').children.at(-1)).toBe(part('-dive'));
    await screen.unmount();
  }
});

test('it leaves bubbles behind its tail, along its way', async () => {
  await render(sea('rises'));

  expect(bubbles()).toHaveLength(6);
  const waits = bubbles().map((group) => {
    expect(group.children).toHaveLength(3);
    // Unseen until the engine plays them, and after.
    expect(styleOf(group).opacity).toBe(0);
    const { left, top } = styleOf(group) as { left: number; top: number };
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(PHONE.width);

    // On its way: where its middle was at that part of it.
    const [start, end] = [0, 1].map((at) => sailAt(PHONE.width, at).translateX);
    const passed = (left - PHONE.width / 2 - start!) / (end! - start!);
    expect(top - HEIGHT / 2).toBeCloseTo(sailAt(PHONE.width, passed).translateY);
    const out = Number(givenAnimation(group)!.animationDelay);
    expect(out).toBeGreaterThan(whenOf('sail', passed));
    // Its tail has just left the place, or is about to.
    const further = whenOf('sail', passed + WIDTH / (2 * (end! - start!)));
    expect(out).toBeLessThanOrEqual(further);
    expect(out).toBeLessThan(movements.sail.duration);
    return out;
  });
  expect(waits).toEqual(waits.toSorted((a, b) => a - b));
});

test('little moves: its two ways, three waves, the mascot and its bubbles', async () => {
  const { rerender } = await render(sea('rises'));
  // The rise, three drifts, the way of the mascot, its arc, the ten strips of its body, six groups.
  expect(moving()).toHaveLength(22);

  await rerender(sea('falls'));
  expect(moving()).toHaveLength(23);
});

test('VoiceOver never meets it, and it takes no touch itself', async () => {
  for (const phase of ['rises', 'covers', 'falls'] as const) {
    await render(sea(phase));

    expect(screen.queryByTestId(/^(rising|mascot)/)).toBeNull();
    expect(part('').props.pointerEvents).toBe('none');
    await screen.unmount();
  }
});
