// The titles of the blocks of Aujourd'hui, that rise from behind their line (touch-and-depth design D4),
// and the stroke of ink that the scroll draws under three of them (D5), on the real engine of Reanimated.
// jest plays no CSS animation: the one of an opening is read as given.
import { AccessibilityInfo, StyleSheet } from 'react-native';

import {
  advance,
  aroundEachTest,
  DONE,
  drag,
  drawn,
  film,
  hidden,
  layOut,
  layOutScene,
  scrollTo,
  showAt,
  shown,
  stopAt,
  today,
} from './scene/__fixtures__/scene';
import {
  comeTo,
  everyItem,
  FIRST,
  layOutPage,
  page,
  showWhole,
  tellContent,
  visible,
  wholeEdition,
} from './__fixtures__/thread';

import { within } from 'expo-router/testing-library';
import { DAY, setFontScale, showEdition, top } from '@/features/edition/__fixtures__/edition';
import { anEdition, anItem } from '@/features/offline/__fixtures__/builders';
import { liftPress, touchDown } from '@/testing/press';
import { allTexts, press, settle, styleOf } from '@/testing/renderApp';
import {
  aroundTitle,
  dotDrawn,
  dotWrites,
  strokeDrawn,
  strokeWrites,
  titleBelow,
  titleOpening,
} from '@/testing/title';
import * as inkStroke from '@/ui/art/InkStroke';
import * as movements from '@/ui/motion/movements';

jest.mock('@/ui/motion/movements', () => {
  const actual = jest.requireActual<typeof movements>('@/ui/motion/movements');
  return { ...actual, titleRiseOf: jest.fn(actual.titleRiseOf) };
});

jest.mock('@/ui/art/InkStroke', () => {
  const actual = jest.requireActual<typeof inkStroke>('@/ui/art/InkStroke');
  return { ...actual, InkStroke: jest.fn(actual.InkStroke) };
});

aroundEachTest();

/** The parts of the page with a title, and it. */
const PARTS = {
  'edition-head': "L'édition du matin",
  'followed-section': 'Tu suis',
  'edition-general': 'Actualités',
  'edition-tech': 'Ta veille',
  'reading-head': 'À lire',
  'today-forgotten': 'Remonté à la surface',
} as const;
type Part = keyof typeof PARTS;
const titleOf = (part: Part) => within(drawn(part)).getByText(PARTS[part], hidden);

/** The heads of two blocks, that the fixtures of the thread do not know. */
async function layOutHeads(): Promise<void> {
  await layOut('edition-head', 0, 90);
  await layOut('reading-head', 0, 57);
  await advance(50);
}

/** Aujourd'hui with every title it can have, laid out. */
async function showTitles(...given: Parameters<typeof showWhole>) {
  const app = await showWhole(...given);
  await layOutHeads();
  return app;
}

/** How far the page is scrolled when the top of « À lire » comes into view. */
const readingComesAt = () => page.rooms[4]! + 72 - visible();

describe('The title of a block rises from behind its line', () => {
  test('The title of a part rises as the part enters', async () => {
    await showTitles();
    const title = () => titleOf('reading-head');
    const at = readingComesAt();
    // Wholly behind its line, in a frame that cuts it.
    expect(titleBelow(title())).toBe(1);
    expect(StyleSheet.flatten(aroundTitle(title()).at(-1)!.props.style).overflow).toBe('hidden');

    await drag(at - 60, at - 20);
    expect([shown('reading-head'), titleBelow(title())]).toEqual([0, 1]);
    await scrollTo(at + 10);
    const seen = await film(420, () => ({
      part: shown('reading-head')!,
      title: titleBelow(title())!,
    }));

    const ways = seen.map(({ title: below }) => below);
    expect(ways).toEqual(ways.toSorted((one, other) => other - one));
    // A fifth of the title is still to come when nine tenths of its block are there.
    const nearly = seen.find(({ part }) => part >= 0.9)!;
    expect(nearly.part).toBeLessThan(1);
    expect(nearly.title).toBeGreaterThan(0.2);
    expect(seen.at(-1)).toEqual({ part: 1, title: 0 });

    // Once: away, then back, it is there.
    await scrollTo(0);
    await scrollTo(at - 20);
    await scrollTo(at + 10);
    expect(await film(100, () => titleBelow(title()))).toEqual(Array(7).fill(0));
  });

  test('each title further down waits for its own part, the others are at their place', async () => {
    await showTitles();
    const below = () =>
      Object.fromEntries(
        (Object.keys(PARTS) as Part[]).map((part) => [part, titleBelow(titleOf(part))]),
      );
    const waiting = () => (Object.keys(PARTS) as Part[]).filter((part) => shown(part) === 0);
    // The scene and the head of the edition fill the screen, « Tu suis » is under the tab bar.
    expect(waiting()).toEqual([
      'edition-general',
      'edition-tech',
      'reading-head',
      'today-forgotten',
    ]);

    await drag(0);
    for (let distance = 0; distance <= page.end; distance += 20) {
      const wait = waiting();
      for (const [part, title] of Object.entries(below())) {
        expect(title).toBeGreaterThanOrEqual(wait.includes(part as Part) ? 1 : 0);
        expect(title! < 1).toBe(!wait.includes(part as Part));
      }
      await scrollTo(distance);
    }
    await advance(400);
    expect(Object.values(below())).toEqual([0, 0, 0, 0, 0, 0]);
  });

  test('The title of the edition rises when it is first shown', async () => {
    await showTitles({
      // « J'ai terminé » will not be kept.
      openQueue: async (db) => ({ ...db, write: () => Promise.reject(new Error('Injected')) }),
    });
    const title = () => titleOf('edition-head');
    const opening = titleOpening(title());
    expect(opening).toMatchObject({ animationDuration: 520, animationFillMode: 'backwards' });
    const [text, given] = [title(), jest.mocked(movements.titleRiseOf).mock.calls.length];

    // The same title, given nothing else: neither by the scroll, nor by the minutes, nor by a larger text.
    await drag(100, 200);
    for (const distance of [page.end, 0]) {
      await scrollTo(distance);
    }
    await advance(120_000);
    const { fontSize } = styleOf(title());
    await setFontScale(2);
    expect(styleOf(title()).fontSize).toBeLessThan(Number(fontSize));

    expect(title()).toBe(text);
    expect(titleOpening(title())).toEqual(opening);
    expect(titleBelow(title())).toBe(0);

    // The edition that comes back, still to read, is not shown for the first time.
    await press(today().getByRole('button', { name: DONE }));
    await settle();
    expect(title()).not.toBe(text);
    expect([titleOpening(title()), titleBelow(title())]).toEqual([null, 0]);
    expect(jest.mocked(movements.titleRiseOf).mock.calls).toHaveLength(given);
  });

  test('an edition made again in the day is another one: its title rises', async () => {
    const app = await showTitles();
    const [title, given] = [
      titleOf('edition-head'),
      jest.mocked(movements.titleRiseOf).mock.calls.length,
    ];
    const again = anEdition(DAY, { ...wholeEdition, made_at: `${DAY}T05:40:00Z` });
    app.server.editions.kept = [again];
    await app.syncs({});

    expect(titleOf('edition-head')).not.toBe(title);
    expect(titleOpening(titleOf('edition-head'))).toMatchObject({ animationDuration: 520 });
    expect(jest.mocked(movements.titleRiseOf).mock.calls.length).toBeGreaterThan(given);
  });

  test('it waits for the launch screen to leave, which hides it', async () => {
    const under: unknown[] = [];
    const app = await showEdition(wholeEdition, {
      content: { items: everyItem() },
      launch: (launch) => {
        launch.onExit = () => under.push(titleOpening(titleOf('edition-head')));
      },
    });

    // Under it the title is at its place; then it is behind its line until the page is seen.
    expect(app.launch.exits).toHaveLength(1);
    expect(under).toEqual([null]);
    expect(titleOpening(titleOf('edition-head'))).toMatchObject({
      animationDelay: app.launch.exits[0]!.duration,
    });
  });

  test('below the visible area, the title of the edition rises when the scroll reaches it', async () => {
    await showWhole();
    // At a large text size, the scene is higher.
    await layOut('edition', 900, 1_700);
    await layOutHeads();
    const title = () => titleOf('edition-head');
    expect([shown('edition-head'), titleBelow(title())]).toEqual([0, 1]);

    const at = 900 - visible();
    await drag(at - 20, at + 10);
    const seen = await film(420, () => titleBelow(title())!);
    expect(seen[0]).toBeGreaterThan(0.3);
    expect(seen.at(-1)).toBe(0);
  });

  test('a morning that has gone by names itself in the bar, and its sections are there', async () => {
    await showEdition([anEdition(DAY), anEdition('2026-12-15', wholeEdition)]);
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));

    expect(top().queryByText(/^L'édition/, hidden)).toBeNull();
    for (const title of ['Tu suis', 'Actualités', 'Ta veille']) {
      expect(aroundTitle(top().getByText(title))).toEqual([]);
    }
  });

  test('« Tout voir » enters with the title of « À lire », and VoiceOver meets the two', async () => {
    await showTitles();
    const head = within(drawn('reading-head'));

    expect(head.getAllByRole('header', { name: 'À lire' })).toHaveLength(1);
    expect(head.getByRole('button', { name: /^Tout voir/ })).toBeTruthy();
    // On the view that a fast scroll moves, which holds them.
    expect(styleOf(head.getByTestId('elastic-block', hidden))).toMatchObject({
      flexDirection: 'row',
    });
    // Level with it: as much above the title as its stroke takes under it.
    const stroke = head.getByTestId('ink-stroke', hidden);
    const { height, marginTop } = styleOf(stroke);
    expect(styleOf(stroke.parent!).paddingTop).toBe(Number(height) + Number(marginTop));
  });
});

describe('A stroke of ink underlines the title of a block', () => {
  /** The heads that have a stroke, in order. */
  const UNDERLINED = ['edition-head', 'reading-head', 'today-forgotten'] as const;
  const strokes = () => today().getAllByTestId('ink-stroke', hidden);
  const strokeIn = (part: Part) => within(drawn(part)).getByTestId('ink-stroke', hidden);
  const drawnOfAll = () => strokes().map(strokeDrawn);
  const dotsOfAll = () => strokes().map(dotDrawn);
  /** How far the page is scrolled when the title of « À lire » is `down` what shows, 1 at its bottom. */
  const readingAt = (down: number) => readingComesAt() + (1 - down) * visible();

  test('the three heads have one, the sections of the edition none', async () => {
    await showTitles();

    expect(strokes()).toEqual(UNDERLINED.map(strokeIn));
  });

  test('it is not seen whole before the page is laid out, then going back', async () => {
    await showEdition(wholeEdition, { content: { items: everyItem() } });
    expect(drawnOfAll()).toEqual([0, 0, 0]);

    await layOutScene();
    await layOutPage();
    await layOutHeads();
    const [edition, ...below] = drawnOfAll();
    expect(edition).toBeGreaterThan(0);
    expect(edition).toBeLessThan(1);
    expect(below).toEqual([0, 0]);
  });

  test('The stroke is drawn as its title goes up the screen', async () => {
    await showTitles();
    const stroke = () => strokeDrawn(strokeIn('reading-head'));
    expect(stroke()).toBe(0);

    // Halfway from 90 % of what shows to 42 %.
    await drag(readingAt(1.1), readingAt(0.91));
    expect(stroke()).toBe(0);
    await scrollTo(readingAt(0.66));
    expect(stroke()).toBeCloseTo(0.5, 5);
    await stopAt(readingAt(0.66));
    await advance(60_000);
    expect(stroke()).toBeCloseTo(0.5, 5);

    await scrollTo(readingAt(0.42) + 1);
    expect(stroke()).toBe(1);
    // Then back, with the finger.
    await scrollTo(readingAt(0.78));
    expect(stroke()).toBeCloseTo(0.25, 5);
    await scrollTo(readingAt(1));
    expect(stroke()).toBe(0);
  });

  test('The dot comes last', async () => {
    await showTitles();
    const drawnNow = () => [
      strokeDrawn(strokeIn('reading-head')),
      dotDrawn(strokeIn('reading-head')),
    ];
    expect(drawnNow()).toEqual([0, 0]);

    await drag(readingAt(1.1), readingAt(0.91));
    await scrollTo(readingAt(0.5));
    expect(drawnNow()).toEqual([expect.closeTo(5 / 6, 5), 0]);
    await scrollTo(readingAt(0.2));
    expect(drawnNow()).toEqual([1, 1]);
  });

  test('at the end of the page every stroke is whole, however short the page is', async () => {
    await showWhole();
    // A last block so short that its title never leaves the bottom of the screen.
    await layOutPage(FIRST, { 'today-forgotten': 40 });
    await layOutHeads();
    await scrollTo(page.end - 300);
    expect(drawnOfAll()).toEqual([1, 1, 0]);
    await scrollTo(page.end);
    expect(drawnOfAll()).toEqual([1, 1, 1]);
    expect(dotsOfAll()).toEqual([1, 1, 1]);

    // A page that does not scroll at all: « À lire » is at the bottom of the screen.
    await showAt('09:00', { content: { items: [anItem({ title: 'Tarte tatin' })] } });
    await layOutPage(FIRST, { 'today-reading': 90 });
    await layOut('reading-head', 0, 57);
    await advance(50);
    expect(page.end).toBe(0);
    expect(drawnOfAll()).toEqual([1]);
    expect(dotsOfAll()).toEqual([1]);
  });

  test('a page that grows under its end takes a stroke back gently', async () => {
    await showWhole();
    await layOutPage(FIRST, { 'today-forgotten': 40 });
    await layOutHeads();
    await comeTo(page.end);
    expect(drawnOfAll()).toEqual([1, 1, 1]);

    await tellContent(page.end + visible() + 400);
    const goes = await film(400, () => drawnOfAll()[2]!);
    expect(goes).toEqual(goes.toSorted((one, other) => other - one));
    expect(new Set(goes).size).toBeGreaterThan(5);
    // Its title is a little over the bottom of the screen, where a stroke has just started.
    expect(goes.at(-1)).toBeLessThan(0.3);
    expect(goes.at(-1)).toBe(goes.at(-3));
  });

  test('VoiceOver does not meet the stroke', async () => {
    await showTitles();

    expect(strokes()).toHaveLength(3);
    expect(today().queryAllByTestId('ink-stroke')).toEqual([]);
    for (const stroke of strokes()) {
      expect(stroke.props).toMatchObject({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
        pointerEvents: 'none',
      });
      expect(allTexts(stroke)).toEqual([]);
    }
    // The headings are those of the blocks, each once.
    for (const [part, name] of Object.entries(PARTS)) {
      expect(within(drawn(part)).getAllByRole('header', { name })).toHaveLength(1);
    }
  });

  test('The scroll draws no stroke again', async () => {
    const drawings = jest.mocked(inkStroke.InkStroke).mockClear();
    await showTitles();
    expect(drawings.mock.calls.length).toBeGreaterThanOrEqual(3);
    drawings.mockClear();

    // Each wave, then each dot.
    const read = () => [
      ...strokes().map((stroke) => [strokeDrawn(stroke), strokeWrites(stroke)] as const),
      ...strokes().map((stroke) => [dotDrawn(stroke), [dotWrites(stroke)]] as const),
    ];
    let before = read();
    let written = 0;
    for (let step = 1; step <= 120; step += 1) {
      await scrollTo((step * page.end) / 120);
      const now = read();
      now.forEach(([drawnNow, writes], index) => {
        const [drawnBefore, those] = before[index]!;
        if (drawnNow === drawnBefore) {
          // Whole, or not started: nothing is written over it.
          expect([0, 1]).toContain(drawnNow);
          writes.forEach((write, view) => expect(write).toBe(those[view]));
        } else {
          written += 1;
        }
      });
      before = now;
    }

    expect(written).toBeGreaterThan(10);
    expect([drawnOfAll(), dotsOfAll()]).toEqual([
      [1, 1, 1],
      [1, 1, 1],
    ]);
    expect(drawings).not.toHaveBeenCalled();
  });
});

describe('Nothing moves with reduced motion', () => {
  test('With reduced motion no ink spreads, rises nor is drawn', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showEdition(wholeEdition, { content: { items: everyItem() } });
    const parts = Object.keys(PARTS) as Part[];
    const still = () => {
      expect(parts.flatMap((part) => aroundTitle(titleOf(part)))).toEqual([]);
      expect(today().getAllByTestId('ink-stroke', hidden).map(strokeDrawn)).toEqual([
        null,
        null,
        null,
      ]);
      expect(today().queryAllByTestId('ink-drop', hidden)).toEqual([]);
    };
    // Before iOS has laid anything out.
    still();
    await layOutScene();
    await layOutPage();
    await layOutHeads();
    for (const distance of [400, 1_500, page.end]) {
      await scrollTo(distance);
      still();
    }

    const card = today().getAllByTestId('reading-card')[0]!;
    await touchDown(card);
    await advance(200);
    still();
    await liftPress(card);
  });
});
