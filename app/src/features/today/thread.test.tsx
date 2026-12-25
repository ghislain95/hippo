// The ink thread between the blocks of Aujourd'hui (today-thread, living-today design D6, D7): where it is,
// and how the scroll draws it.
import { AccessibilityInfo, Dimensions, processColor, StyleSheet } from 'react-native';

import {
  advance,
  aroundEachTest,
  drag,
  drawn,
  film,
  hidden,
  hold,
  inTheme,
  layOutScene,
  PHONE,
  scrollTo,
  showAt,
  SMALL,
  stopAt,
  today,
} from './scene/__fixtures__/scene';
import {
  comeTo,
  everyItem,
  FIRST,
  GAP,
  layOutPage,
  page,
  placePage,
  roomHosts,
  rooms,
  showWhole,
  tellContent,
  tipIn,
  wholeEdition,
  type Host,
} from './__fixtures__/thread';

import { act, within } from 'expo-router/testing-library';
import { DAY, showEdition, top } from '@/features/edition/__fixtures__/edition';
import { anEdition, anItem } from '@/features/offline/__fixtures__/builders';
import { allTexts, goBack, press, settle, styleOf, textOf } from '@/testing/renderApp';
import * as reveal from '@/ui/motion/Reveal';
import { THREAD } from '@/ui/motion/thread';
import tokens from '@/ui/theme/tokens.json';
import * as theme from '@/ui/theme/useTheme';

jest.mock('@/ui/motion/Reveal', () => {
  const actual = jest.requireActual<typeof reveal>('@/ui/motion/Reveal');
  return {
    ...actual,
    Reveal: jest.fn(actual.Reveal),
    RevealColumn: jest.fn(actual.RevealColumn),
    usePlaceInPage: jest.fn(actual.usePlaceInPage),
  };
});
jest.mock('@/ui/theme/useTheme', () => {
  const actual = jest.requireActual<typeof theme>('@/ui/theme/useTheme');
  return { ...actual, useTheme: jest.fn(actual.useTheme) };
});

/** React Native's own reading of a gradient: one it does not understand is dropped, with no error. */
const { default: readGradient } = jest.requireActual<{
  default: (value: string) => { colorStops: { color: unknown; position: unknown }[] }[];
}>('react-native/Libraries/StyleSheet/processBackgroundImage');

aroundEachTest();

const BLOCKS = [
  'edition',
  'followed-section',
  'edition-general',
  'edition-tech',
  'today-resume',
  'today-reading',
  'today-forgotten',
];
/** The rooms and the blocks, in the order they are drawn. */
const order = () =>
  today()
    .queryAllByTestId(new RegExp(`^(${[GAP, ...BLOCKS].join('|')})$`), hidden)
    .map(({ props }) => String(props.testID));

const sides = () => rooms().map(({ starts, ends }) => [starts, ends]);
const everyDrawn = () => rooms().map((room) => room.drawn);

describe("An ink thread links the blocks of Aujourd'hui", () => {
  test('The thread crosses from side to side', async () => {
    await showWhole();

    expect(order()).toEqual([
      GAP,
      'edition',
      'followed-section',
      GAP,
      'edition-general',
      GAP,
      'edition-tech',
      GAP,
      'today-resume',
      GAP,
      'today-reading',
      GAP,
      'today-forgotten',
    ]);
    // From the right, where the mascot of the scene goes under.
    expect(sides()).toEqual([
      ['right', 'left'],
      ['left', 'right'],
      ['right', 'left'],
      ['left', 'right'],
      ['right', 'left'],
      ['left', 'right'],
    ]);
    for (const crossing of today().getAllByTestId('thread-crossing', hidden)) {
      expect(styleOf(crossing).tintColor).toBe(tokens.colors.light.accent);
    }
  });

  test('A block that is not there leaves no thread', async () => {
    const item = anItem({ title: 'Tarte tatin' });
    const app = await showAt('09:00', { content: { items: [item, anItem({ title: 'Pain' })] } });
    await layOutPage();
    expect(order()).toEqual([GAP, 'today-reading']);
    expect(sides()).toEqual([['right', 'left']]);

    await app.syncs({ items: [{ ...item, read_status: 'in_progress', read_progress: 0.2 }] });
    await layOutPage();
    expect(order()).toEqual([GAP, 'today-resume', GAP, 'today-reading']);
    expect(sides()).toEqual([
      ['right', 'left'],
      ['left', 'right'],
    ]);

    // Finished: the thread before « À lire » is the first one again.
    await app.syncs({ items: [{ ...item, read_status: 'read' }] });
    await advance(50);
    expect(order()).toEqual([GAP, 'today-reading']);
    expect(sides()).toEqual([['right', 'left']]);
  });

  test('without « Tu suis », nothing comes between the title of the edition and its first section', async () => {
    await showEdition({ ...wholeEdition, followed_quiet: 0 });
    expect(order()).toEqual([GAP, 'edition', 'edition-general', GAP, 'edition-tech']);

    // Read, it is one line, which unfolds.
    await press(today().getByRole('button', { name: "J'ai terminé" }));
    expect(order()).toEqual([GAP, 'edition']);
  });

  test('The thread is never behind a text', async () => {
    for (const width of [SMALL.width, 440]) {
      await hold({ ...PHONE, width });
      await showWhole();

      expect(roomHosts()).toHaveLength(6);
      for (const room of roomHosts()) {
        expect(allTexts(room)).toEqual([]);
        // It cuts what goes past its edges, and is as high as what is between the two blocks: its margins
        // take back the gaps of its column.
        const { overflow, height, marginVertical, marginHorizontal } = styleOf(room);
        expect([overflow, height]).toEqual(['hidden', THREAD.height]);
        expect(marginVertical).toBe(-gapAround(room));
        // And as wide as the window, where the mascot reads its way.
        expect(marginHorizontal).toBe(-sideAround(room));
      }
      for (const block of BLOCKS.slice(1)) {
        expect(within(drawn(block)).queryAllByTestId(/^thread-/, hidden)).toEqual([]);
      }
    }
  });

  test('it fades into the page at both ends of a room, where the blocks are written', async () => {
    for (const scheme of ['light', 'dark'] as const) {
      inTheme(scheme);
      await showWhole();
      const { background } = tokens.colors[scheme];
      for (const ends of today().getAllByTestId('thread-ends', hidden)) {
        const [gradient] = readGradient(String(styleOf(ends).backgroundImage));
        expect(gradient!.colorStops).toEqual([
          { color: processColor(background), position: null },
          { color: processColor(`${background}00`), position: 14 },
          { color: processColor(`${background}00`), position: THREAD.height - 14 },
          { color: processColor(background), position: null },
        ]);
      }
    }
  });

  // That iOS does take it out is seen on a device only (living-today design D9).
  test('a room holds one view, to be taken out of the page off the screen', async () => {
    await showWhole();
    expect(roomHosts()).toHaveLength(6);
    for (const room of roomHosts()) {
      expect(room.props.removeClippedSubviews).toBe(true);
      expect(room.children).toHaveLength(1);
      const [held] = room.children as Host[];
      expect(held!.props.collapsable).toBe(false);
      expect(styleOf(held!)).toMatchObject({ position: 'absolute', top: 0, bottom: 0 });
    }
  });

  test('The previous mornings have no thread', async () => {
    await showEdition([anEdition(DAY), anEdition('2026-12-15', wholeEdition)]);
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));

    expect(top().getByTestId('followed-section')).toBeVisible();
    expect(top().queryAllByTestId(/^thread-/, hidden)).toEqual([]);
    const sections = top().getByTestId('edition-view');
    expect(styleOf(sections).gap).toBe(tokens.spacing.xl);
    expect(sections.children).toHaveLength(5);

    await goBack();
    await goBack();
    await settle();
    expect(roomHosts().length).toBeGreaterThan(0);
  });

  test('VoiceOver does not meet the thread', async () => {
    await showWhole();
    const read = allTexts(drawn('today-screen')).map(textOf);

    expect(today().queryAllByTestId(/^thread-/)).toEqual([]);
    for (const room of roomHosts()) {
      expect(room.props).toMatchObject({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
        pointerEvents: 'none',
      });
    }
    expect(read.filter((text) => /^(Tu suis|Actualités|À lire)$/.test(text))).toHaveLength(3);
  });
});

describe('The thread is drawn by the scroll', () => {
  test('it stays where the finger stops, and goes back with it', async () => {
    await showWhole();
    // In the edition, which has columns of its own.
    await scrollTo(tipIn(page.rooms[2]!, THREAD.height / 4));
    expect(everyDrawn()).toEqual([1, 1, expect.closeTo(0.25, 5), 0, 0, 0]);

    // Then the room before « À lire ».
    const middle = tipIn(page.rooms[4]!, THREAD.height / 2);
    await drag(middle - 200, middle);
    expect(everyDrawn()).toEqual([1, 1, 1, 1, expect.closeTo(0.5, 5), 0]);

    await stopAt(middle);
    await advance(60_000);
    expect(everyDrawn()[4]).toBeCloseTo(0.5, 5);

    await scrollTo(middle - THREAD.height);
    expect(everyDrawn()).toEqual([1, 1, 1, 1, 0, 0]);
  });

  test('at the end of the page every crossing is whole, however short the page is', async () => {
    await showWhole();
    await scrollTo(page.end);
    expect(everyDrawn()).toEqual([1, 1, 1, 1, 1, 1]);

    // A page that does not scroll at all.
    await showAt('09:00', { content: { items: [anItem({ title: 'Tarte tatin' })] } });
    await layOutPage(-900);
    expect(page.end).toBe(0);
    expect(everyDrawn()).toEqual([1]);
  });

  test('as the page opens, the blocks that come do not take back what is drawn', async () => {
    await showAt('09:00', { content: { items: [anItem({ title: 'Tarte tatin' })] } });
    // The scene alone, before the copy is read: iOS tells its height too.
    await tellContent(FIRST);
    await advance(50);

    // A page a little higher than the screen: its end is near.
    await placePage(FIRST, { 'today-reading': 420 });
    const seen = await film(400, everyDrawn);
    expect(seen.filter((now) => now.some((done) => done > 0))).toEqual([]);
  });

  test('The scroll draws no room again', async () => {
    const counted = [reveal.usePlaceInPage, reveal.Reveal, reveal.RevealColumn, theme.useTheme];
    /** How many rooms, blocks, then parts of the screen of any kind were drawn since the last call. */
    const drawings = () => {
      const [room = 0, block = 0, column = 0, any = 0] = counted.map((given) => {
        const { length } = jest.mocked(given as jest.Mock).mock.calls;
        jest.mocked(given as jest.Mock).mockClear();
        return length;
      });
      return { rooms: room, blocks: block + column, any };
    };
    drawings();
    await showWhole();
    expect(drawings().rooms).toBeGreaterThanOrEqual(6);

    const inView: ReturnType<typeof drawings>[] = [];
    for (let step = 1; step <= 40; step += 1) {
      await scrollTo((step * page.end) / 40);
      inView.push(drawings());
    }

    expect(inView.filter((step) => step.rooms + step.blocks > 0)).toEqual([]);
    // The scene alone, once: when the bar turns to its water.
    expect(inView.filter(({ any }) => any > 0)).toHaveLength(1);
  });
});

describe('The thread gives way to the text and to stillness', () => {
  test('With reduced motion the thread is whole and still', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showEdition(wholeEdition, { content: { items: everyItem() } });
    // Before iOS has laid anything out.
    expect(everyDrawn()).toEqual([1, 1, 1, 1, 1, 1]);
    await layOutScene();
    await layOutPage();
    const before = sides();

    for (const distance of [400, 1_500, page.end]) {
      await scrollTo(distance);
      expect(everyDrawn()).toEqual([1, 1, 1, 1, 1, 1]);
      expect(sides()).toEqual(before);
    }
    expect(today().queryAllByTestId(/^thread-(frame|content|mascot)$/, hidden)).toEqual([]);
  });

  test('motion reduced while the page is open, then allowed again: the thread is where it was', async () => {
    await showWhole();
    await comeTo(tipIn(page.rooms[4]!, THREAD.height / 2));
    const before = rooms();
    expect(before[4]).toMatchObject({ drawn: expect.closeTo(0.5, 5), mascot: { opacity: 1 } });

    await reduceMotion(true);
    expect(rooms()).toEqual(
      before.map(({ starts, ends }) => ({ starts, ends, drawn: 1, mascot: null })),
    );

    await reduceMotion(false);
    expect(rooms()).toEqual(before);
  });

  test('At the accessibility text sizes there is no thread', async () => {
    await showWhole();
    const gaps = () =>
      ['edition-general', 'today-resume'].map((testID) => gapAround(drawn(testID)));
    const before = gaps();
    expect(roomHosts()).toHaveLength(6);

    const window = Dimensions.get('window');
    await act(async () => Dimensions.set({ window: { ...window, fontScale: 1.786 } }));

    expect(order()).toEqual(BLOCKS);
    expect(gaps()).toEqual(before);
    expect(before).toEqual([tokens.spacing.xl, tokens.spacing.lg]);
  });
});

/** iOS reduces motion, or no more, while the app runs. */
async function reduceMotion(reduced: boolean): Promise<void> {
  await act(async () =>
    jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
      if (type === 'reduceMotionChanged') {
        (listener as (reduced: boolean) => void)(reduced);
      }
    }),
  );
  await advance(50);
}

/** The styles of what a room or a block is in, from the nearest. */
function stylesAround(host: ReturnType<typeof drawn>) {
  const styles: { gap?: number; padding?: number; paddingHorizontal?: number }[] = [];
  for (let around = host.parent; around !== null; around = around.parent) {
    styles.push({
      ...styleOf(around),
      ...StyleSheet.flatten(around.props.contentContainerStyle),
    });
  }
  return styles;
}

/** How far from the edge of the screen its column is. */
const sideAround = (host: ReturnType<typeof drawn>) =>
  stylesAround(host).reduce(
    (side, { padding = 0, paddingHorizontal = padding }) => side + paddingHorizontal,
    0,
  );

/** The gap of the column that a room or a block is in: that of the edition, or of the screen. */
const gapAround = (host: ReturnType<typeof drawn>) =>
  stylesAround(host).find(({ gap }) => gap !== undefined)!.gap!;
