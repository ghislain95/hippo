// The slide of the category and of the rows it goes past (category-card design D3), on the real engine
// of Reanimated.
import { AccessibilityInfo } from 'react-native';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';
// Before the app, whose test library puts the mock of Reanimated back for what is loaded after it.
import '@/ui/motion/MakesWay';

import { act, fireEvent, screen } from 'expo-router/testing-library';

import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import { aCategory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { press, renderApp, setHeaderHeight, settle, styleOf } from '@/testing/renderApp';

import tokens from '@/ui/theme/tokens.json';

import { button, choose, field, fill, openTab, rows, type } from '../__fixtures__/categoryCard';

jest.unmock('react-native-reanimated');

const CONTENT = {
  categories: [
    aCategory(4, 'Maison', { display_color: '#946F04', color: '#946F04' }),
    aCategory(5, 'Ménage', { parent_id: 4 }),
    aCategory(9, 'Tech'),
  ],
};

/** The frame of each row, which moves, in order. */
const frames = () => screen.getAllByTestId(/^card-(place|self)$/).map((shown) => shown.parent!);
const moving = () =>
  frames().map((frame) => {
    const given = givenAnimation(frame);
    const [first] = given === null ? [] : Object.values(given.animationName as object);
    return given === null ? null : [first.transform[0].translateY, given.animationDuration];
  });
const layOut = async (heights: number[]) => {
  for (const [index, frame] of frames().entries()) {
    await fireEvent(frame, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 370, height: heights[index] } },
    });
  }
};

beforeEach(async () => {
  resetReducedMotion();
  await setPhone(402);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

test('the category slides under its new place, and those between make room for it', async () => {
  await renderApp({ content: CONTENT, initialUrl: '/category/new' });
  expect(rows()).toHaveLength(5);
  await layOut([52, 60, 52, 46, 52]);
  expect(moving()).toEqual([null, null, null, null, null]);

  await choose('Ménage, dans Maison');

  // Premier niveau, Maison, Ménage, the category, Tech.
  expect(moving()).toEqual([null, [60, 300], [60, 300], [-98, 420], null]);
  // It goes over the rows it passes.
  expect(frames().map((frame) => styleOf(frame.parent!).zIndex)).toEqual([
    undefined,
    undefined,
    undefined,
    1,
    undefined,
  ]);
  await settle(500);
  expect(moving()).toEqual([null, null, null, null, null]);
});

test('a place touched before the end goes on from where each row is', async () => {
  await renderApp({ content: CONTENT, initialUrl: '/category/new' });
  await layOut([52, 60, 52, 46, 52]);
  await choose('Ménage, dans Maison');
  await settle(100);

  await choose('Premier niveau');

  // Not from their new places: what was left of each way is added.
  const [, self, maison, menage] = moving() as [number, number][];
  expect(self![0]).toBeGreaterThan(0);
  expect(self![0]).toBeLessThan(98);
  expect(maison![0]).toBeGreaterThan(-60);
  expect(maison![0]).toBeLessThan(0);
  expect(menage![0]).toBeCloseTo(maison![0]);
});

test('neither a search nor a sync makes anything slide', async () => {
  const app = await renderApp({ content: CONTENT, initialUrl: '/category/new' });
  await layOut([52, 60, 52, 46, 52]);

  await type('Chercher dans tes catégories', 'menage');
  await choose('Ménage, dans Maison');
  expect(moving()).toEqual([null, null, null, null, null]);
  await app.syncs({ categories: [aCategory(12, 'Actus')] });
  expect(moving()).toEqual([null, null, null, null, null, null]);
});

/** How far the tabs with the list, then the list among them, have to come, and in which time. */
const together = () =>
  [screen.getByTestId('card-panel'), screen.getByTestId('category-card').parent!].map((shown) => {
    const given = givenAnimation(shown);
    const [first] = given === null ? [] : Object.values(given.animationName as object);
    return given === null ? null : [first.transform[0].translateY, given.animationDuration];
  });
const HEADER = 396;
const openTall = async () => {
  await renderApp({ content: CONTENT, initialUrl: '/category/new' });
  await setHeaderHeight(60);
  await fireEvent(screen.getByTestId('card-over'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 402, height: HEADER } },
  });
};
const search = () => field('Chercher dans tes catégories');

test('the tabs and the list go up as one over the header, and down as one', async () => {
  await openTall();
  expect(together()).toEqual([null, null]);
  await fireEvent.scroll(screen.getByTestId('category-card'), {
    nativeEvent: { contentOffset: { x: 0, y: 30 } },
  });

  await fireEvent(search(), 'focus');
  const way = HEADER - 60;
  // The list had gone 30 points further: it comes from where it was.
  expect(together()).toEqual([
    [way, 300],
    [-30, 300],
  ]);
  await settle(400);
  expect(together()).toEqual([null, null]);

  await fireEvent(search(), 'blur');
  expect(together()).toEqual([[-way, 300], null]);
});

test('the holes the rows leave as they slide show their surface, not the page', async () => {
  await renderApp({ content: CONTENT, initialUrl: '/category/new' });
  await layOut([52, 60, 52, 46, 52]);
  const ground = () => screen.queryByTestId('card-ground', { includeHiddenElements: true });
  expect(ground()).toBeNull();

  await choose('Ménage, dans Maison');

  expect(styleOf(ground()!)).toMatchObject({
    // Under the header of the list, as long as its rows: those told, and the others at their pace.
    position: 'absolute',
    top: '100%',
    height: 262,
    backgroundColor: tokens.colors.light.surface,
    borderRadius: tokens.radius.card,
  });
  // Before the rows, so under them.
  await settle(500);
  expect(ground()).toBeNull();

  // What is found takes their place at once.
  await choose('Tech');
  expect(ground()).not.toBeNull();
  await type('Chercher dans tes catégories', 'tech');
  expect(ground()).toBeNull();
});

test('With reduced motion the card does not move', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  await renderApp({ content: CONTENT, initialUrl: '/category/new' });
  await act(async () => undefined);
  await layOut([52, 60, 52, 46, 52]);

  await choose('Maison');
  expect(rows()[2]).toBe('Ta catégorie, nouvelle, dans Maison');
  expect(moving()).toEqual([null, null, null, null, null]);
  await fireEvent(search(), 'focus');
  expect(together()).toEqual([null, null]);
  await openTab('Couleur et icône');
  await press(button('Vert'));
  expect(fill()).toBe('#4B6A3B');
});
