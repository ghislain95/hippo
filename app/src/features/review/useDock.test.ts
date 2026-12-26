// Where the row is and where a card goes in it (review-deck design D10). An iPhone 390 points wide and
// 844 high, which keeps 83 points at its bottom and whose header takes 98.
import { act, renderHook } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import type { CategoryNode } from '@/features/offline/categoryTree';
import type { ReviewEntry } from '@/features/offline/queries';

import type { DeckCard } from './deck';
import { useDock } from './useDock';

jest.mock('@/ui/tabBar', () => ({ useBottomInset: () => 83 }));

const window = Dimensions.get('window');
const setWindow = (size: object) =>
  act(async () =>
    Dimensions.set({ window: { ...window, width: 390, height: 844, fontScale: 1, ...size } }),
  );

beforeEach(async () => {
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
/** The buttons, and the gap the row keeps above them. */
const BUTTONS = 62;
const BAR = BUTTONS + 8;
const TILE = 56;
/** What the native bars leave: 844 - 98 - 83. */
const VISIBLE = 663;
const BOX = { y: 100, width: 358, height: 400 };

type Layout = Parameters<typeof useDock>[1];

/** `aiming`: the item whose card would go to its tile, let go now. */
async function dockAt(
  front: number,
  { aiming, ...layout }: Partial<Layout> & { aiming?: string } = {},
  shown: readonly DeckCard[] = cards,
) {
  const { result } = await renderHook(() =>
    useDock(
      {
        cards: shown,
        front,
        entries,
        roots,
        aiming: aiming === undefined ? null : `item:${aiming}`,
      },
      {
        box: BOX,
        headerHeight: HEADER,
        visibleHeight: VISIBLE,
        barHeight: BUTTONS,
        night: false,
        ...layout,
      },
    ),
  );
  return result.current;
}

/** The middle of a card once it is in its tile, from the top of the screen. */
const middleOf = (goal: { y: number; scale: number }) =>
  HEADER + BOX.y + goal.y + (goal.scale * BOX.height) / 2;

const idsOf = ({ tiles }: Awaited<ReturnType<typeof dockAt>>) => tiles.map(({ id }) => id);

test('a card ends in the middle of its tile, above the buttons, shown or not yet', async () => {
  const dock = await dockAt(0);
  const goal = dock.goalOf(cards[0]!)!;

  expect([dock.size, dock.bottom, dock.lowered]).toEqual([TILE, 83 + BAR, 0]);
  expect(dock.height).toBe(BAR + TILE);
  expect(idsOf(dock)).toEqual([]);
  // Alone in the row once it is there.
  expect(goal.x).toBe(0);
  expect(middleOf(goal)).toBeCloseTo(844 - 83 - BAR - TILE / 2);
  expect(dock.goalOf(cards[1]!)).toBeNull();
});

test('a card goes where its tile is once it is passed, and comes back from there', async () => {
  const [before, after] = [await dockAt(2), await dockAt(3)];
  const goal = before.goalOf(cards[2]!)!;

  expect(idsOf(before)).toEqual([TECH]);
  expect(idsOf(after)).toEqual([TECH, CUISINE]);
  // The second of two.
  expect(goal.x).toBe(TILE / 2);
  expect(after.goalOf(cards[2]!)).toEqual(goal);
});

test('the last card ends lower: the row goes down with it, where the buttons were', async () => {
  const goal = (await dockAt(2)).goalOf(cards[2]!)!;
  expect(middleOf(goal)).toBeCloseTo(844 - 83 - TILE / 2);

  expect(await dockAt(3)).toMatchObject({ bottom: 83 + BAR, lowered: BAR, height: TILE });
});

test('the row goes when it would leave less than 320 points to the card', async () => {
  // From the top of the cards: 16 under them, the row, then the buttons.
  const left = (y: number) => VISIBLE - y - 16 - TILE - BAR;
  const y = VISIBLE - 16 - TILE - BAR - 320;

  expect(left(y)).toBe(320);
  expect((await dockAt(3, { box: { ...BOX, y } })).present).toBe(true);
  const without = await dockAt(3, { box: { ...BOX, y: y + 1 } });
  expect([without.present, without.tiles, without.goalOf(cards[0]!)]).toEqual([false, [], null]);
});

test('nothing is said of the row before the screen is measured', async () => {
  expect((await dockAt(3, { box: { y: 0, width: 0, height: 0 } })).present).toBe(false);
});

test('its room is the same whatever it shows, and there is none for proposals alone', async () => {
  const roomOf = ({ present, size, bottom, height }: Awaited<ReturnType<typeof dockAt>>) => ({
    present,
    size,
    bottom,
    height,
  });
  const empty = await dockAt(0);

  expect(empty).toMatchObject({ present: true, tiles: [] });
  expect(roomOf(await dockAt(1))).toEqual(roomOf(empty));
  expect(roomOf(await dockAt(0, { aiming: 'helm' }))).toEqual(roomOf(empty));
  // An item of À trier may be given a category from its card: its row has its room already.
  expect(roomOf(await dockAt(0, {}, [cards[1]!]))).toEqual(roomOf(empty));
  expect((await dockAt(0, {}, [{ kind: 'proposal', key: 'category:7' }])).present).toBe(false);
});

test('the tiles follow the text size, as many as the width takes', async () => {
  await setWindow({ width: 130, fontScale: 1.2 });
  const dock = await dockAt(3);

  expect(dock.size).toBeCloseTo(TILE * 1.2);
  expect(dock.tiles).toHaveLength(1);
});

test('a card aims at the tile of its root category, which comes for it', async () => {
  const aimedBy = async (aiming?: string) => {
    const dock = await dockAt(0, { aiming });
    return [dock.aimed, idsOf(dock)];
  };

  expect(await aimedBy('helm')).toEqual([TECH, [TECH]]);
  expect(await aimedBy('tatin')).toEqual([CUISINE, [CUISINE]]);
  expect(await aimedBy('note')).toEqual([null, []]);
  expect(await aimedBy()).toEqual([null, []]);
});

test('where the card in front goes does not change as it aims: its finger holds it', async () => {
  const goal = (await dockAt(2)).goalOf(cards[2]!);

  expect((await dockAt(2, { aiming: 'tatin' })).goalOf(cards[2]!)).toEqual(goal);
});
