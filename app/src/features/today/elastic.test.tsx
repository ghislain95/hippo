// Aujourd'hui that a fast scroll stretches (today-pile design D7), on the app's real routes and on the
// real engine of Reanimated, with the places of an iPhone.
import { AccessibilityInfo } from 'react-native';

import {
  advance,
  aroundEachTest,
  drawn,
  END,
  hidden,
  layOut,
  layOutScene,
  PHONE,
  stopAt,
  today,
} from './scene/__fixtures__/scene';
import {
  everyItem,
  GAP,
  layOutPage,
  page,
  roll,
  showWhole,
  type Host,
} from './__fixtures__/thread';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { captureLink } from '@/features/capture/__fixtures__/sheet';
import { setFontScale, showEdition, stories } from '@/features/edition/__fixtures__/edition';
import { anEdition } from '@/features/offline/__fixtures__/builders';
import { drawnStyle } from '@/testing/motion';
import { press, textOf } from '@/testing/renderApp';
import { THREAD } from '@/ui/motion/thread';

import { unanswered } from './__fixtures__/reading';

jest.unmock('react-native-reanimated');

aroundEachTest();

/** Points a millisecond: 3 000 a second. */
const FAST = 3;

type Block = { id: string; top: number; height: number; host: Host };

const READ_AT = '2026-12-16T06:00:00Z';
const EDITION = 1_900;
/** The blocks that the thread does not know, in the block they are in: from its top, and how high. */
const OTHERS: Record<string, { within: string; y: number; height: number }> = {
  'edition-head': { within: 'edition', y: 0, height: 90 },
  'edition-foot': { within: 'edition', y: 1_490, height: 290 },
  'edition-ways': { within: 'edition', y: 1_800, height: 90 },
  'reading-head': { within: 'today-reading', y: 0, height: 57 },
  'reading-part': { within: 'today-reading', y: 69, height: 1_031 },
};

/** Lays out what `layOutPage` does not. */
async function layOutOthers(): Promise<void> {
  for (const [id, { y, height }] of Object.entries(OTHERS)) {
    await layOut(id, y, height);
  }
  await advance(50);
}

/** Every block that the scroll may move and every room, from top to bottom, at its place. */
function blocks(): Block[] {
  const moving = today()
    .getAllByTestId('elastic-block', hidden)
    .map((host) => {
      const id = String(host.parent!.props.testID);
      const other = OTHERS[id];
      const own = page.blocks[other?.within ?? id]!;
      return { id, host, top: own.y + (other?.y ?? 0), height: other?.height ?? own.height };
    });
  const rooms = today()
    .getAllByTestId(GAP, hidden)
    .map((host, rank) => ({ id: GAP, host, top: page.rooms[rank]!, height: THREAD.height }));
  return [...moving, ...rooms].sort((one, other) => one.top - other.top);
}

/** How far down from its place a view is drawn. */
const lowerBy = (host: Host) => {
  const steps = (drawnStyle(host).transform ?? []) as { translateY?: number }[];
  return steps.reduce((sum, { translateY = 0 }) => sum + translateY, 0) + 0;
};
const moves = (all: Block[]) => all.map(({ host }) => lowerBy(host));
const inSight = (all: Block[], distance: number) =>
  all.filter(({ top, height }) => {
    const place = PHONE.bar + top - distance;
    return place < PHONE.height && place + height > 0;
  });

/** Every text under the first room is in one block that a scroll moves, and in one only. */
function expectAllToFollow(): void {
  const all = drawn('today-screen').queryAll(() => true);
  const first = all.findIndex(({ props }) => props.testID === GAP);
  expect(first).toBeGreaterThan(-1);
  const texts = all.slice(first).filter(({ type }) => type === 'Text');
  expect(texts.length).toBeGreaterThan(3);
  for (const text of texts) {
    let times = 0;
    for (let around: Host | null = text; around !== null; around = around.parent) {
      times += around.props.testID === 'elastic-block' ? 1 : 0;
    }
    expect([textOf(text), times]).toEqual([textOf(text), 1]);
  }
}

/** Aujourd'hui with every block, laid out. */
async function show(options: Parameters<typeof showWhole>[0] = {}): Promise<Block[]> {
  await showWhole(options);
  await layOutPage(undefined, { edition: EDITION });
  await layOutOthers();
  return blocks();
}

/** Throws the page from one place to the other, and reads it at each image. */
async function throwPage(from: number, to: number, read: (distance: number) => void) {
  let image = 0;
  const images = Math.ceil(Math.abs(to - from) / FAST / 16);
  await roll(from, to, FAST, () => {
    image += 1;
    read(from + ((to - from) * image) / images);
  });
}

describe("Aujourd'hui is stretched by a fast scroll", () => {
  test("The blocks of Aujourd'hui spread and never overlap", async () => {
    const all = await show();
    expect(all.map(({ id }) => id)).toEqual([
      ...[GAP, 'edition-head', 'followed-section', GAP, 'edition-general', GAP, 'edition-tech'],
      ...['edition-foot', 'edition-ways', GAP, 'today-resume', GAP, 'reading-head'],
      ...['reading-part', GAP, 'today-forgotten'],
    ]);

    for (const [from, to] of [
      [0, page.end],
      [page.end, 0],
    ] as const) {
      let furthest = 0;
      await throwPage(from, to, (distance) => {
        const seen = inSight(all, distance);
        const [first] = all;
        // Up, the first room stays: the block under it goes into it.
        const spread = moves(seen.filter((block) => block !== first));
        spread
          .slice(1)
          .forEach((move, index) => expect(move).toBeGreaterThanOrEqual(spread[index]! - 1e-9));
        spread.forEach((move) => expect(Math.abs(move)).toBeLessThanOrEqual(34));
        furthest = Math.max(furthest, ...spread.map(Math.abs));
      });
      // Seen, and not a hair.
      expect(furthest).toBeGreaterThan(20);
      await advance(600);
    }
  });

  // One that did not follow would be gone over by those under it.
  test.each([
    ['with an edition to read', { general: stories(2), tech: stories(1, 'Outil') }],
    ['once the edition is read', { general: stories(2), read_at: READ_AT }],
    ['with an edition without events', { general: [], tech: [] }],
    ['with the edition of the day before', [anEdition('2026-12-15')]],
    ['without an edition of the last days', []],
  ])('all that is under the first room follows, once: %s', async (name, edition) => {
    await showEdition(edition, { content: { items: everyItem() } });
    expectAllToFollow();

    if (name === 'once the edition is read') {
      await press(today().getByRole('button', { name: 'Édition du matin lue' }));
      expect(today().getByTestId('edition-general', hidden)).toBeOnTheScreen();
      expectAllToFollow();
    }
  });

  test('« Rien à lire » only goes down: it may come right under what stays', async () => {
    await showEdition({ general: stories(1), read_at: READ_AT }, unanswered);
    await layOutScene();
    await layOutPage(undefined, { edition: EDITION });
    await layOut('today-empty', 0, 200);
    await layOut('nothing-to-read', 1_500, 200);
    await advance(50);
    const block = within(drawn('today-empty')).getByTestId('elastic-block', hidden);
    expect(within(block).getByText('Rien à lire', hidden)).toBeOnTheScreen();

    const seen: number[] = [];
    await throwPage(0, page.end, () => seen.push(lowerBy(block)));
    expect(Math.max(...seen)).toBeGreaterThan(5);
    seen.length = 0;
    await advance(600);
    await throwPage(page.end, 0, () => seen.push(lowerBy(block)));
    expect(new Set(seen)).toEqual(new Set([0]));
  });

  test("The blocks of Aujourd'hui are back once the scroll stops", async () => {
    const all = await show();
    await throwPage(0, 1_500, () => {});
    expect(Math.max(...moves(all).map(Math.abs))).toBeGreaterThan(15);

    await stopAt(1_500);
    await advance(500);

    expect(new Set(moves(all))).toEqual(new Set([0]));
    const written = () =>
      all.map(({ host }) => (host.props.jestAnimatedStyle as { value: object }).value);
    const before = written();
    await advance(1_000);
    written().forEach((style, index) => expect(style).toBe(before[index]));
  });

  test('The scene keeps its place under a fast scroll', async () => {
    await showEdition({ general: stories(4), tech: stories(2, 'Outil') }, unanswered);
    await captureLink('https://example.com/a');
    await layOutScene();
    // Under the scene: the line of the sync, then the captures to send.
    await layOutPage(END + 160);
    await layOut('edition-head', 0, 90);
    await advance(50);
    const still = [/^Hors ligne/, 'À envoyer · 1'].map(
      (text) => today().getAllByText(text, hidden)[0]!,
    );
    const [room] = page.rooms;

    let highest = 0;
    await throwPage(900, 0, () => {
      for (const view of [drawn('today-scene'), ...still]) {
        for (let around: Host | null = view; around !== null; around = around.parent) {
          expect(around.props.testID).not.toBe('elastic-block');
        }
      }
      expect(lowerBy(drawn('today-scene'))).toBe(0);
      const head = within(drawn('edition-head')).getByTestId('elastic-block', hidden);
      highest = Math.min(highest, lowerBy(head));
    });

    expect(highest).toBeLessThan(-5);
    // The first block goes up in the room over it, which is higher.
    expect(page.blocks.edition!.y + highest).toBeGreaterThan(room!);
  });

  test("Aujourd'hui is one block with reduced motion and with large texts", async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const all = await show();
    const expectStill = (blocksShown: Block[]) =>
      expect(new Set(moves(blocksShown))).toEqual(new Set([0]));
    const crossing = within(all[0]!.host).getByTestId('thread-room', hidden);
    await throwPage(0, 1_500, () => {
      expectStill(all);
      expect(lowerBy(crossing)).toBe(0);
    });

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
    await act(async () => {
      jest
        .mocked(AccessibilityInfo.addEventListener)
        .mock.calls.forEach(
          ([type, listener]) =>
            type === 'reduceMotionChanged' && (listener as (on: boolean) => void)(false),
        );
    });
    await setFontScale(1.786);
    await layOutPage(undefined, { edition: EDITION });
    await layOutOthers();
    expect(today().queryAllByTestId(GAP, hidden)).toEqual([]);
    const large = today().getAllByTestId('elastic-block', hidden);
    await throwPage(1_500, 0, () => expect(new Set(large.map(lowerBy))).toEqual(new Set([0])));
    await setFontScale(1);

    // The same page, thrown the same way, is stretched otherwise.
    await layOutPage(undefined, { edition: EDITION });
    await layOutOthers();
    let furthest = 0;
    await throwPage(0, 1_500, () => {
      furthest = Math.max(furthest, ...moves(blocks()).map(Math.abs));
    });
    expect(furthest).toBeGreaterThan(15);
  });

  test('A previous morning is not stretched', async () => {
    await showEdition(
      { general: stories(4), tech: stories(2, 'Outil') },
      { initialUrl: '/editions/2026-12-16' },
    );
    const past = screen.getByTestId('past-edition-screen', hidden);

    expect(within(past).getByTestId('edition-general', hidden)).toBeOnTheScreen();
    expect(within(past).queryAllByTestId('elastic-block', hidden)).toEqual([]);
    for (let y = 0; y < 900; y += FAST * 16) {
      await fireEvent.scroll(past, { nativeEvent: { contentOffset: { x: 0, y } } });
      await advance(16);
      const [step] = drawnStyle(within(past).getByTestId('edition-tech', hidden)).transform ?? [];
      expect(step?.translateY ?? 0).toBe(0);
    }
  });
});

test('A fast scroll takes the thread with its blocks', async () => {
  const all = await show();
  const first = all[0]!;
  const drawing = () => lowerBy(within(first.host).getByTestId('thread-room', hidden));

  for (const [from, to] of [
    [0, page.end],
    [page.end, 0],
  ] as const) {
    let highest = 0;
    await throwPage(from, to, (distance) => {
      const seen = inSight(all, distance);
      seen.slice(1).forEach((under, index) => {
        const above = seen[index]!;
        // What the first room draws ends with the block under it.
        const move = lowerBy(above.host) + (above === first ? drawing() : 0);
        expect(above.top + above.height + move).toBeLessThanOrEqual(
          under.top + lowerBy(under.host) + 1e-9,
        );
      });
      expect(lowerBy(first.host)).toBeGreaterThanOrEqual(0);
      highest = Math.min(highest, drawing());
    });
    if (to === 0) {
      expect(highest).toBeLessThan(-5);
    }
    await advance(600);
    expect([lowerBy(first.host), drawing()]).toEqual([0, 0]);
  }
});
