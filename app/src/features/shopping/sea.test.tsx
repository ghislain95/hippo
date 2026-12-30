// The sea of the shopping list (shopping-list-screen, bare-screens design D2), on the real engine of
// Reanimated and on the app's real routes. What moves here is imported before the app, whose test library
// puts the mock back for what is loaded after it.
import { AccessibilityInfo, Dimensions, processColor } from 'react-native';
import * as ReactNative from 'react-native';

// Aujourd'hui, mounted in the tab beside.
import '@/features/today/usePageScroll';
import '@/ui/art/InkStroke';
import '@/ui/art/InkThread';
import '@/ui/motion/ElasticReveal';
import '@/ui/Screen';
import '@/features/today/scene/SceneStrip';
import '@/features/today/scene/TodayScene';
import './ShoppingSea';
import './useSea';
import { drawnStyle, givenAnimation, resetReducedMotion } from '@/testing/motion';

import { act, fireEvent, isHiddenFromAccessibility, screen } from 'expo-router/testing-library';
import { aShoppingLine, type ShoppingLine } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  inTop,
  press,
  renderApp,
  setHeaderHeight,
  settle,
  statusBar,
  styleOf,
  textOf,
  topBar,
  topBarItems,
  topScrollEdge,
  within,
} from '@/testing/renderApp';
import { WAVE } from '@/ui/art/Wave';
import { movements } from '@/ui/motion/movements';
import tokens from '@/ui/theme/tokens.json';

import { plain, recipeLines } from './__fixtures__/lines';
import { seaSizes } from './seaSizes';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const [INK, IVORY] = [tokens.colors.light.text, tokens.colors.dark.text];
const PHONE = { width: 402, height: 874 };
const BAR = 116;
/** Where a link opens the list. */
const TAB = 'library';
const { rise, air, crest } = seaSizes(PHONE);

const setWindow = (changes: Partial<typeof window>) =>
  act(async () => Dimensions.set({ window: { ...window, ...PHONE, ...changes } }));
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** A press is kept, then the list read again: less than half a movement of the sea, seen on its way. */
const kept = () => settle(400);
/** The sea has had its time; one more image for React. */
const swelled = () => advance(movements.swell.duration + 50);

let mockScheme: 'light' | 'dark' = 'light';

beforeEach(async () => {
  mockScheme = 'light';
  jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => mockScheme);
  resetReducedMotion();
  await setWindow({ fontScale: 1 });
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

/** The list opened by a link, in the morning unless said. */
async function show(shopping: ShoppingLine[], time = '10:00') {
  const app = await renderApp({
    initialUrl: '/shopping',
    content: {},
    shopping,
    now: `2026-12-03T${time}:00+01:00`,
    writes: (writes) => {
      writes.networkOff = true;
    },
  });
  await setHeaderHeight(BAR);
  return app;
}

const at = (testID: string) => inTop(TAB).getByTestId(testID, hidden);
const downOf = (testID: string) => drawnStyle(at(testID)).transform![0]!.translateY! + 0;
/** How far the sea has risen, as a part of its way. */
const level = () => -downOf('sea-near') / rise;
/** The mascot: 0 under the water, 1 out of it. */
const out = () => 1 - downOf('sea-mascot') / (air - crest);
const said = () =>
  allTexts(at('sea-water'))
    // Not the digits of a number that rolls, each in a text of its own in the one that is read.
    .filter((text) => !isHiddenFromAccessibility(text) && text.parent?.type !== 'Text')
    .map((text) => plain(textOf(text)));
const row = (name: string) =>
  within(screen.getByTestId('shopping-list')).getByRole('checkbox', {
    name: new RegExp(`^${name}`),
  });
const mascotMoves = () =>
  givenAnimation(within(at('sea-mascot')).getByTestId('mascot-body', hidden)) !== null;

const lines = (names: string[], taken = 0) =>
  names.map((name, index) => aShoppingLine(name, { ticked: index < taken }));
const SIX = () => [
  ...recipeLines('Curry', { written: 4 }, [
    ['1', 'oignon'],
    ['2', 'carottes'],
    ['1', 'citron'],
  ]),
  ...recipeLines('Tarte', { written: 4 }, [
    ['3', 'pommes'],
    ['100 g', 'beurre'],
  ]),
  aShoppingLine('éponges'),
];

describe('The sea of the list rises as things are taken', () => {
  test('The sea rises with each thing taken', async () => {
    await show(SIX());
    expect(said()).toEqual(['6 à prendre', 'pour 2 recettes']);
    expect(level()).toBeCloseTo(0);

    await press(row('Oignon'));
    // Said at once, before the water is there.
    expect(said()).toEqual(['5 à prendre', 'pour 2 recettes']);
    expect(level()).toBeLessThan(1 / 6);
    await swelled();

    expect(level()).toBeCloseTo(1 / 6);
    // Both seas together.
    expect(downOf('sea-behind')).toBe(downOf('sea-near'));
  });

  test('it takes 900 ms, and goes down from where it is when a tick is taken back', async () => {
    await show(lines(['café', 'riz']));
    await press(row('Café'));
    await advance(movements.swell.duration / 3);
    const halfway = level();
    expect(halfway).toBeGreaterThan(0);
    expect(halfway).toBeLessThan(0.45);

    await press(row('Café'));
    // Neither a jump nor a stop on its way.
    await advance(16);
    expect(Math.abs(level() - halfway)).toBeLessThan(0.05);
    await swelled();

    expect(level()).toBeCloseTo(0);
    expect(said()).toEqual(['2 à prendre']);
  });

  test('The mascot comes out once all is taken', async () => {
    await show(lines(['café', 'riz'], 1));
    expect(said()).toEqual(['1 à prendre']);
    expect([out(), mascotMoves()]).toEqual([0, false]);

    await press(row('Riz'));
    await swelled();
    expect(said()).toEqual(['Tout est pris']);
    expect([out(), level(), mascotMoves()]).toEqual([1, 1, true]);
    expect(isHiddenFromAccessibility(at('sea-mascot'))).toBe(true);

    await press(row('Riz'));
    await swelled();
    expect(said()).toEqual(['1 à prendre']);
    expect([out(), mascotMoves()]).toEqual([0, false]);
    expect(level()).toBeCloseTo(0.5);
  });

  test('a sun that has set is not seen through the water', async () => {
    await show(lines(['café']), '20:05');

    const frame = styleOf(within(at('sea-sky')).getByTestId('scene-sky-frame', hidden));
    expect(frame.overflow).toBe('hidden');
    // The sea behind hides all of it, at its lowest as at its highest.
    expect(Number(frame.bottom)).toBeGreaterThanOrEqual(Number(styleOf(at('sea-behind')).bottom));
  });

  test('under the water, nothing of the mascot is drawn', async () => {
    await show(lines(['café']));

    // Its crest is where its frame, which cuts it, ends: at the lowest line of the sea.
    expect(styleOf(at('sea-mascot-frame'))).toMatchObject({ overflow: 'hidden', bottom: 0 });
    expect(Number(styleOf(at('sea-mascot')).top) + downOf('sea-mascot')).toBe(
      styleOf(at('sea-sky')).height,
    );
  });

  test('a list that holds nothing has no mascot, once the one that was out is under again', async () => {
    const mascot = () => inTop(TAB).queryByTestId('sea-mascot', hidden);
    await show([]);
    expect(said()).toEqual(['Rien à acheter']);
    expect(mascot()).toBeNull();
    await tearDown();

    await show(lines(['café'], 1));
    expect(out()).toBe(1);
    await press(screen.getByRole('button', { name: 'Retirer les cochés' }));
    await kept();
    expect(said()).toEqual(['Rien à acheter']);
    expect(out()).toBeGreaterThan(0);
    await swelled();

    expect(mascot()).toBeNull();
  });

  test('A list half taken opens at its level', async () => {
    const levels: number[] = [];
    await show(lines(['café', 'riz', 'lait', 'pain'], 2));
    levels.push(level());
    await advance(16);
    levels.push(level());

    expect(levels).toEqual([0.5, 0.5]);
    expect(said()).toEqual(['2 à prendre']);
  });

  test('The sea changes at once with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show(lines(['café', 'riz']));

    await press(row('Café'));
    await kept();
    expect(level()).toBeCloseTo(0.5);

    await press(row('Riz'));
    await kept();
    expect(said()).toEqual(['Tout est pris']);
    expect([level(), out(), mascotMoves()]).toEqual([1, 1, false]);
  });

  test('what is written is on the near water, under its lines, at every text size', async () => {
    for (const fontScale of [1, 1.353, 3.1]) {
      await setWindow({ fontScale });
      await show(SIX());

      // The water has no height of its own: that of its text, under the lines of its swell.
      const water = styleOf(at('sea-water'));
      expect(water.height).toBeUndefined();
      expect(water.paddingTop).toBe(WAVE.foot - WAVE.line);
      // It is never lower than at the start, and goes to the end of the scene once risen.
      const { top, bottom } = styleOf(at('sea-near'));
      expect([top, bottom]).toEqual([-WAVE.line, -rise]);
      for (const text of ['6 à prendre', /^pour 2/]) {
        expect(styleOf(within(at('sea-water')).getByText(text)).color).toBe(IVORY);
      }
      await tearDown();
    }
  });
});

describe('The bar is over the sea', () => {
  const bar = () => ({
    title: topBar(TAB).titleColor,
    glass: topBar(TAB).userInterfaceStyle,
    clock: statusBar(),
    menu: topBarItems(TAB).map(({ tintColor }) => tintColor),
  });
  const scrollTo = async (distance: number) => {
    await fireEvent.scroll(screen.getByTestId('shopping-list'), {
      nativeEvent: { contentOffset: { x: 0, y: distance - BAR } },
    });
    await advance(250);
  };
  const SKY = { title: 'transparent', glass: 'light', clock: 'dark', menu: [processColor(INK)] };
  const WATER = { title: IVORY, glass: 'dark', clock: 'light', menu: [processColor(IVORY)] };

  test('it has the colours of the sky, then of the water, and its title is always named', async () => {
    await show(lines(['café', 'riz']));
    await fireEvent(at('sea-water'), 'layout', {
      nativeEvent: { layout: { x: 0, y: air, width: 402, height: 140 } },
    });
    expect(topBar(TAB)).toMatchObject({ title: 'Courses', translucent: true });
    expect(topScrollEdge(TAB)).toBe('hidden');
    expect(bar()).toEqual(SKY);

    // The sea is at its lowest, and has not passed under it yet; half risen, it has.
    await scrollTo(air - rise / 4);
    expect(bar()).toEqual(SKY);
    await press(row('Café'));
    await swelled();
    expect(bar()).toEqual(WATER);

    await scrollTo(0);
    expect(bar()).toEqual(SKY);
  });

  test('by night it is ivory from the start', async () => {
    mockScheme = 'dark';
    await show(lines(['café']), '23:00');

    expect(bar()).toEqual({ ...WATER, title: 'transparent' });
  });
});
