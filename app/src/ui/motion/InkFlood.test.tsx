// The ink that floods the screen (hundredth-item design D8), on the real engine of Reanimated. jest plays
// no CSS animation: what is checked is the movement the engine is given, and what is there without it.
import { act, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { lookOf } from '@/features/today/scene/moments';
import { drawnStyle, givenAnimation } from '@/testing/motion';
import { resetSettings, tellSetting } from '@/testing/settings';
import { contrast, mix } from '@/ui/colour';
import { INK_GROUND, ON_PICTURE } from '@/ui/onPicture';

import { InkFlood } from './InkFlood';
import { floodOf } from './movements';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const disc = () => screen.queryByTestId('ink-flood', hidden);
const ground = () => screen.queryByTestId('ink-ground', hidden);
const styleOf = (view: ReturnType<typeof screen.getByTestId>) =>
  StyleSheet.flatten(view.props.style) as Record<string, unknown>;
const numbers = (...names: string[]) => names.map((name) => Number(styleOf(disc()!)[name]));

beforeEach(resetSettings);
afterEach(() => act(async () => Dimensions.set({ window })));

test('the ink spreads from the middle of the screen to its corners, its edge beyond them', async () => {
  // The smallest iPhone, an iPhone 18 Pro, one that folds.
  for (const [width, height] of [
    [375, 667],
    [402, 874],
    [800, 900],
  ] as const) {
    await act(async () => Dimensions.set({ window: { ...window, width, height } }));
    await render(<InkFlood there={false} />);

    const [left, top, wide, high] = numbers('left', 'top', 'width', 'height') as [
      number,
      number,
      number,
      number,
    ];
    expect([left + wide / 2, top + high / 2]).toEqual([width / 2, height / 2]);
    const [radius, edge] = numbers('borderRadius', 'borderWidth') as [number, number];
    // Round, and hardly larger than it has to be: one sees it come all along.
    expect([wide, high]).toEqual([2 * radius, 2 * radius]);
    const beyond = radius - edge - Math.hypot(width, height) / 2;
    expect(beyond).toBeGreaterThanOrEqual(0);
    expect(beyond).toBeLessThan(2);
    expect(givenAnimation(disc()!)).toMatchObject(floodOf());
    await screen.unmount();
  }
});

test('its front is a line one sees from halfway on, before it reaches the sides', async () => {
  for (const [width, height] of [
    [375, 667],
    [402, 874],
    [440, 956],
  ] as const) {
    await act(async () => Dimensions.set({ window: { ...window, width, height } }));
    await render(<InkFlood there={false} />);

    const [radius, edge] = numbers('borderRadius', 'borderWidth') as [number, number];
    // It grows with the disc: how wide it is as that one reaches the sides of the window.
    expect((edge * (width / 2)) / radius).toBeGreaterThanOrEqual(1.5);
    // The crest of a wave, never a band.
    expect(edge).toBeLessThanOrEqual(4);
    await screen.unmount();
  }
});

test('nothing of it is seen before the engine plays it, and it is a layer iOS draws by itself', async () => {
  await render(<InkFlood there={false} />);

  // Its own place is where its movement starts: a point.
  expect(drawnStyle(disc()!).transform).toEqual([{ scale: 0 }]);
  expect(ground()).toBeNull();
  // Without it, React Native would paint the edge in a picture as large as the disc.
  expect(styleOf(disc()!)).toMatchObject({ overflow: 'hidden', borderWidth: 4 });
  expect(disc()!.children).toEqual([]);
});

test('once it is there, by the clock, a plain surface is, whatever was played', async () => {
  const { rerender } = await render(<InkFlood there={false} />);
  await rerender(<InkFlood there />);

  expect(disc()).toBeNull();
  expect(givenAnimation(ground()!)).toBeNull();
  expect(styleOf(ground()!)).toEqual({
    ...StyleSheet.flatten(StyleSheet.absoluteFill),
    backgroundColor: INK_GROUND,
  });
});

test('with reduced motion it is there at once, and nothing spreads', async () => {
  await render(<InkFlood there={false} />);
  expect(ground()).toBeNull();
  await act(async () => tellSetting('reduceMotionChanged', true));

  expect(ground()).toBeOnTheScreen();
  expect(disc()).toBeNull();
});

test('VoiceOver never meets it, and it takes no touch', async () => {
  for (const there of [false, true]) {
    await render(<InkFlood there={there} />);
    expect(screen.queryByTestId(/^ink-/)).toBeNull();
    expect((ground() ?? disc())!.props.pointerEvents).toBe('none');
    await screen.unmount();
  }
});

test('The ink is seen over the night and read', async () => {
  await render(<InkFlood there={false} />);
  const { backgroundColor, borderColor } = styleOf(disc()!) as Record<string, string>;
  expect(backgroundColor).toBe(INK_GROUND);
  // Its edge is laid on the ink itself, which goes under it (`RCTViewComponentView.mm`).
  const [ivory, share] = [borderColor!.slice(0, 7), Number.parseInt(borderColor!.slice(7), 16)];
  expect(ivory).toBe(ON_PICTURE);
  const edge = mix(INK_GROUND, ivory, share / 0xff);

  expect(contrast(edge, INK_GROUND)).toBeGreaterThanOrEqual(3);
  for (const scheme of ['light', 'dark'] as const) {
    const { sky, sea } = lookOf('night', scheme);
    for (const colour of [...Object.values(sky), ...Object.values(sea)]) {
      expect(contrast(edge, colour)).toBeGreaterThanOrEqual(3);
    }
  }
  expect(contrast(ON_PICTURE, INK_GROUND)).toBeGreaterThanOrEqual(4.5);
});
