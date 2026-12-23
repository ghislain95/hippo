// Where the row is and where a card goes in it (review-deck design D10). An iPhone 390 points wide and
// 844 high, whose tab bar takes 83 points and whose header 98.
import { act, renderHook } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CategoryNode } from '@/features/offline/categoryTree';
import type { ReviewEntry } from '@/features/offline/queries';

import type { DeckCard } from './deck';
import { useDock } from './useDock';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: jest.fn(() => ({ top: 47, bottom: 83, left: 0, right: 0 })),
}));

const window = Dimensions.get('window');
const setWindow = (size: object) =>
  act(async () =>
    Dimensions.set({ window: { ...window, width: 390, height: 844, fontScale: 1, ...size } }),
  );

beforeEach(async () => {
  jest.mocked(useSafeAreaInsets).mockClear();
  await setWindow({});
});

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
});

const [TECH, CUISINE] = [3, 9];
const roots = [TECH, CUISINE].map(
  (id) => ({ id, display_icon: 'folder', display_color: '#3A5BC7' }) as CategoryNode,
);
const filedIn = (id: number | null) =>
  ({
    category: id === null ? null : { id, name: '', color: '', icon: 'folder', parents: [] },
  }) as unknown as ReviewEntry;
const card = (id: string): DeckCard => ({ kind: 'item', key: `item:${id}`, id });
/** Helm in Tech, a note in À trier, the cake in Cuisine, the last one. */
const cards = [card('helm'), card('note'), card('tatin')];
const entries = new Map([
  ['helm', filedIn(TECH)],
  ['note', filedIn(null)],
  ['tatin', filedIn(CUISINE)],
]);

const HEADER = 98;
const BAR = 70;
const TILE = 56;
/** What the native bars leave: 844 - 98 - 83. */
const VISIBLE = 663;
const BOX = { y: 100, width: 358, height: 400 };

async function dockAt(front: number, layout: Partial<Parameters<typeof useDock>[1]> = {}) {
  const { result } = await renderHook(() =>
    useDock(
      { cards, front, entries, roots },
      { box: BOX, headerHeight: HEADER, visibleHeight: VISIBLE, barHeight: BAR, ...layout },
    ),
  );
  return result.current;
}

/** The middle of a card once it is in its tile, from the top of the screen. */
const middleOf = (goal: { y: number; scale: number }) =>
  HEADER + BOX.y + goal.y + (goal.scale * BOX.height) / 2;

test('a card ends in the middle of its tile, above the buttons', async () => {
  const dock = await dockAt(0);
  const goal = dock.goalOf(cards[0]!)!;

  expect([dock.size, dock.bottom, dock.lowered]).toEqual([TILE, 83 + BAR, 0]);
  expect(goal.x).toBe(-TILE / 2);
  expect(middleOf(goal)).toBeCloseTo(844 - 83 - BAR - TILE / 2);
  expect(dock.goalOf(cards[1]!)).toBeNull();
});

test('the last card ends lower: the row goes down with it, where the buttons were', async () => {
  const goal = (await dockAt(2)).goalOf(cards[2]!)!;
  expect(goal.x).toBe(TILE / 2);
  expect(middleOf(goal)).toBeCloseTo(844 - 83 - TILE / 2);

  expect(await dockAt(3)).toMatchObject({ bottom: 83 + BAR, lowered: BAR });
});

test('the row goes when it would leave less than 320 points to the card', async () => {
  // From the top of the cards: 16 under them, the row, then the buttons.
  const left = (y: number) => VISIBLE - y - 16 - TILE - BAR;
  const y = VISIBLE - 16 - TILE - BAR - 320;

  expect(left(y)).toBe(320);
  expect((await dockAt(0, { box: { ...BOX, y } })).tiles).toHaveLength(2);
  expect((await dockAt(0, { box: { ...BOX, y: y + 1 } })).tiles).toHaveLength(0);
});

test('nothing is said of the row before the screen is measured', async () => {
  expect((await dockAt(0, { barHeight: 0 })).tiles).toHaveLength(0);
  expect((await dockAt(0, { box: { y: 0, width: 0, height: 0 } })).tiles).toHaveLength(0);
});

test('the tiles follow the text size, as many as the width takes', async () => {
  await setWindow({ width: 130, fontScale: 1.2 });
  const dock = await dockAt(0);

  expect(dock.size).toBeCloseTo(TILE * 1.2);
  expect(dock.tiles).toHaveLength(1);
});

test('a card aims at the tile of its root category', async () => {
  const dock = await dockAt(0);

  expect(cards.map(({ key }) => dock.tileOf(key))).toEqual([TECH, null, CUISINE]);
  expect([dock.tileOf(null), dock.tileOf('category:7')]).toEqual([null, null]);
});
