// The titles of a fiche, that rise from behind their line at its first reading (touch-and-depth design
// D4), and the stroke of ink the scroll then draws under those of its sections (D5), on the app's real
// routes and the real engine of Reanimated. jest plays no CSS animation: the one of the title of the item
// is read as given.
import { AccessibilityInfo, ScrollView, StyleSheet } from 'react-native';

import { drawnStyle, givenAnimation, resetReducedMotion } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import {
  aroundTitle,
  dotDrawn,
  dotWrites,
  strokeDrawn,
  strokeWrites,
  titleBelow,
  titleOpening,
} from '@/testing/title';
// What moves here, before the app, whose test library puts the mock of Reanimated back for what is
// loaded after it. The screen itself has what these give it; Aujourd'hui, under the other tab, has strokes
// too.
import '@/features/today/usePageScroll';
import '@/ui/art/InkStroke';
import '@/ui/motion/Entrance';
import '@/ui/motion/scroll';
import '@/ui/Title';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import {
  anAnalysedItem,
  genericExample,
  openFiche,
  recipeExample,
  techArticleFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { copyWithBlock, itemCard, showReview } from '@/features/review/__fixtures__/review';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  goBack,
  inLibraryList,
  layOutFiche,
  layOutSections,
  press,
  scrollFiche,
  settle,
  styleOf,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import * as inkStroke from '@/ui/art/InkStroke';

jest.unmock('react-native-reanimated');

jest.mock('@/ui/art/InkStroke', () => {
  const actual = jest.requireActual<typeof inkStroke>('@/ui/art/InkStroke');
  return { ...actual, InkStroke: jest.fn(actual.InkStroke) };
});

const IPHONE = { height: 874, headerHeight: 116, tabBarHeight: 83 };
/** Where the template starts, how far apart its sections are, and what shows between the bars. */
const [TEMPLATE, APART, VISIBLE] = [200, 600, 874 - 116 - 83];
const TITLE = 'Conférence Go';
const hidden = { includeHiddenElements: true };

const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};
const aFiche = (overrides: Partial<Item> = {}, fiche: unknown = techArticleFiche()) =>
  anAnalysedItem(fiche, {
    title: TITLE,
    read_status: 'to_read',
    read_progress: 0,
    ...overrides,
  });
const inProgress = (read_progress: number) =>
  ({
    read_status: 'in_progress',
    read_progress,
    read_progress_at: '2026-12-01T08:00:00Z',
  }) as const;

/** The scroll as iOS tells it to Reanimated, `ms` after the last one: `distance` from the top. */
let scroll: ReturnType<typeof followNativeScroll>;
const scrollTo = (distance: number, ms?: number) => scroll(distance - IPHONE.headerHeight, ms);
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

type Host = ReturnType<typeof screen.getByTestId>;
/** The parts of the template the « Sommaire » goes to, in order, and the heading of each. */
const parts = () => within(screen.getByTestId('fiche-template')).getAllByTestId(/^fiche-anchor-/);
const headingOf = (part: Host) => within(part).getAllByRole('header')[0]!;
const itemTitle = () => within(screen.getByRole('header', { name: TITLE })).getByText(TITLE);
/** How far below its place the heading of each part is; null: without a frame. */
const below = () => parts().map((part) => titleBelow(headingOf(part)));

/**
 * Lays the fiche out: a part every 600 points, and `after` points of it from the top of the last one. How
 * far it is scrolled when it is at its end.
 */
async function layOutParts({ after = 1_000 } = {}): Promise<number> {
  const keys = parts().map(({ props }) => String(props.testID).replace('fiche-anchor-', ''));
  const contentHeight = TEMPLATE + (keys.length - 1) * APART + after;
  await layOutFiche({
    templateTop: TEMPLATE,
    templateBottom: TEMPLATE + keys.length * APART,
    ...IPHONE,
  });
  await layOutSections(Object.fromEntries(keys.map((key, index) => [key, index * APART])), {
    contentHeight,
  });
  await advance(50);
  return contentHeight - VISIBLE;
}

beforeEach(() => {
  resetReducedMotion();
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  scroll = followNativeScroll();
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

/** Not the one of « À lire », in the other tab, that is laid out by nobody here. */
const strokes = () =>
  within(screen.getByTestId('fiche-scroll')).getAllByTestId('ink-stroke', hidden);
/** The stroke under the heading of each part. */
const strokeUnder = (part: Host) => within(part).getAllByTestId('ink-stroke', hidden)[0]!;
const drawnUnder = () => parts().map((part) => strokeDrawn(strokeUnder(part)));
const dotsUnder = () => parts().map((part) => dotDrawn(strokeUnder(part)));

describe('The titles of a fiche rise at its first reading', () => {
  test('The titles of a fiche rise at its first reading', async () => {
    await openFiche([aFiche()], accepted);
    const end = await layOutParts();
    expect(parts().length).toBeGreaterThan(3);

    // The title of the item, with its header.
    expect(titleOpening(itemTitle())).toMatchObject({
      animationName: { from: { transform: [{ translateY: '100%' }] } },
      animationDuration: 520,
      animationDelay: givenAnimation(screen.getByTestId('fiche-header'))!.animationDelay,
      animationFillMode: 'backwards',
    });
    // Those of the first screen are there, the others behind their line.
    const count = parts().length;
    const [opening, ...others] = below();
    expect([opening, others]).toEqual([0, Array(count - 1).fill(1)]);

    // Then each once, as its section comes into view.
    await scrollFiche(-IPHONE.headerHeight + 1);
    const seen: (number | null)[][] = [];
    const rises: Record<number, number> = {};
    for (let distance = 0; distance <= end; distance += 15) {
      await scrollTo(distance);
      const now = below();
      now.forEach((left, part) => {
        if (left! < 1 && (seen.at(-1)?.[part] ?? 1) === 1 && part > 0) {
          expect(rises[part]).toBeUndefined();
          rises[part] = distance;
        }
      });
      seen.push(now);
    }
    await advance(420);
    expect(below()).toEqual(Array(count).fill(0));
    // Seen on its way, and never back.
    for (let part = 1; part < count; part += 1) {
      const way = seen.map((now) => now[part]!);
      expect(way.filter((left) => left > 0.2 && left < 1).length).toBeGreaterThan(5);
      expect(way).toEqual(way.toSorted((one, other) => other - one));
      expect(Math.abs(rises[part]! - (TEMPLATE + part * APART - VISIBLE))).toBeLessThan(31);
    }
    await scrollTo(0, 2_000);
    await scrollTo(end, 2_000);
    expect(below()).toEqual(Array(count).fill(0));
  });

  test('The titles of a fiche already read are simply there', async () => {
    const read = {
      read_status: 'read',
      read_progress: 1,
      read_at: '2026-11-25T08:00:00Z',
    } as const;
    for (const reading of [inProgress(0.4), read]) {
      await openFiche([aFiche(reading)], accepted);
      const end = await layOutParts();

      for (const distance of [0, end / 2, end]) {
        await scrollTo(distance);
        for (const title of [itemTitle(), ...parts().map(headingOf)]) {
          expect(aroundTitle(title)).toEqual([]);
        }
      }
      // Its strokes follow the scroll all the same: the page is at its end, then at its top.
      expect(drawnUnder()).toEqual(Array(parts().length).fill(1));
      await scrollTo(0);
      expect(drawnUnder().slice(1)).toEqual(Array(parts().length - 1).fill(0));
      await tearDown();
    }

    // From the review, whose zoom brings the first screen itself; nothing of it was read.
    const item = aFiche();
    await showReview(aReview({ items: [item] }), { content: copyWithBlock({ items: [item] }) });
    await press(itemCard()!);
    await settle();
    await layOutParts();
    expect(aroundTitle(itemTitle())).toEqual([]);
    expect(below()[0]).toBe(0);
    expect(titleOpening(headingOf(parts()[0]!))).toBeNull();
    // Its strokes are for the scroll to draw all the same.
    const [first, ...further] = drawnUnder();
    expect([first, further]).toEqual([1, Array(parts().length - 1).fill(0)]);
  });

  test('The « Sommaire » finds titles at their place', async () => {
    const headings = ['Contexte', 'Réglages', 'Pièges', 'Mesures', 'Suite'];
    const fiche = {
      ...genericExample(),
      sections: headings.map((heading) => ({ heading, body: `Le texte de ${heading}.` })),
      key_points: [],
    };
    await openFiche([aFiche({}, fiche)], accepted);
    await layOutParts();
    expect(below()).toEqual([0, 1, 1, 1, 1]);
    /** Where every title is, at each scroll the fiche makes. */
    const atTheScroll: unknown[] = [];
    const { scrollTo: command } = (
      ScrollView as unknown as { prototype: { scrollTo: jest.Mock<void, [unknown]> } }
    ).prototype;
    command.mockImplementation(() => {
      jest.advanceTimersByTime(16);
      atTheScroll.push(below());
    });
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();

    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    const sheet = within(screen.getByTestId('contents-scroll'));
    await press(sheet.getByRole('button', { name: /^Mesures/ }));
    await settle();
    command.mockReset();

    expect(atTheScroll).toEqual([[0, 0, 0, 0, 0]]);
    // React Native's jest setup draws a text by a component: its instance holds its props.
    const [view, event] = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.at(-1)!;
    expect(event).toBe('focus');
    expect((view as unknown as { props: { children: string } }).props.children).toBe('Mesures');
  });

  test('a title of the fiche stays one heading, and the one of the item is copied by a long press', async () => {
    await openFiche([aFiche()], accepted);
    await layOutParts();

    expect(itemTitle().props.selectable).toBe(true);
    for (const part of parts()) {
      const title = headingOf(part);
      expect(within(part).getAllByRole('header', { name: String(title.children[0]) })).toHaveLength(
        1,
      );
      expect(StyleSheet.flatten(aroundTitle(title).at(-1)!.props.style).overflow).toBe('hidden');
    }
    expect(drawnStyle(screen.getByTestId('fiche-header')).opacity).toBeUndefined();
  });
});

describe('A stroke of ink underlines the title of each section', () => {
  const fifteen = () => ({
    ...genericExample(),
    sections: Array.from({ length: 15 }, (_, index) => ({
      heading: `Partie ${index + 1}`,
      body: `Texte ${index + 1}.`,
    })),
    key_points: [],
  });

  test('at a first reading the scroll draws it, and all are whole at the end', async () => {
    await openFiche([aFiche({}, fifteen())], accepted);
    // Before iOS lays anything out: one that will be drawn is never seen whole, then going back.
    expect(drawnUnder()).toEqual(Array(15).fill(0));
    expect(dotsUnder()).toEqual(Array(15).fill(0));
    // The title of the last one never leaves the bottom of the screen.
    const end = await layOutParts({ after: 40 });
    // The first section is 200 points down, of 675 that show: its wave is whole, its dot nearly.
    expect(drawnUnder()).toEqual([1, ...Array<number>(14).fill(0)]);
    expect(dotsUnder()[0]).toBeCloseTo((0.46 - TEMPLATE / VISIBLE) / 0.24, 5);
    expect(dotsUnder().slice(1)).toEqual(Array(14).fill(0));

    const at = (part: number, down: number) => TEMPLATE + part * APART - down * VISIBLE;
    await scrollTo(at(3, 0.66));
    expect(drawnUnder().slice(0, 5)).toEqual([1, 1, 1, expect.closeTo(0.5, 5), 0]);
    expect(dotsUnder().slice(0, 5)).toEqual([1, 1, 1, 0, 0]);
    await scrollTo(at(3, 0.99));
    expect(drawnUnder()[3]).toBe(0);

    // Its own comes with the last points of the fiche, that the bars do not cover.
    await scrollTo(end - 40);
    expect(drawnUnder()[14]).toBe(1);
    expect(dotsUnder()[14]).toBeGreaterThan(0.5);
    expect(dotsUnder()[14]).toBeLessThan(1);
    await scrollTo(end);
    // Those under the template too, a little further down.
    for (const testID of ['fiche-noted', 'fiche-original', 'next-block']) {
      await fireEvent(screen.getByTestId(testID), 'layout', {
        nativeEvent: { layout: { x: 0, y: end + VISIBLE - 30, width: 370, height: 30 } },
      });
    }
    await advance(50);
    expect(strokes()).toHaveLength(18);
    expect(strokes().map(strokeDrawn)).toEqual(Array(18).fill(1));
    expect(strokes().map(dotDrawn)).toEqual(Array(18).fill(1));
  });

  test('The dot comes last', async () => {
    await openFiche([aFiche({}, fifteen())], accepted);
    await layOutParts();
    const at = (down: number) => TEMPLATE + 3 * APART - down * VISIBLE;
    const third = () => [drawnUnder()[3], dotsUnder()[3]];

    await scrollTo(at(0.95));
    expect(third()).toEqual([0, 0]);
    await scrollTo(at(0.5));
    expect(third()).toEqual([expect.closeTo(5 / 6, 5), 0]);
    await scrollTo(at(0.2));
    expect(third()).toEqual([1, 1]);
  });

  test('what the reading bar covers does not count as seen', async () => {
    await setFontScale(1);
    await openFiche([aFiche({}, fifteen())], accepted);
    await layOutParts();
    const barIs = async (height: number) => {
      await fireEvent(screen.getByTestId('fiche-reading-bar'), 'layout', {
        nativeEvent: { layout: { x: 16, y: 700, width: 370, height } },
      });
      await advance(50);
    };
    /** What the fourth section, this far down the screen, says of the height that is seen. */
    const down = 0.75 * VISIBLE;
    await scrollTo(TEMPLATE + 3 * APART - down);
    const seen = () => {
      const drawn = drawnUnder()[3]!;
      expect(drawn).toBeGreaterThan(0);
      expect(drawn).toBeLessThan(1);
      return down / (0.9 - 0.48 * drawn);
    };

    await barIs(40);
    const before = seen();
    expect(before).toBeLessThanOrEqual(VISIBLE - 40);
    await barIs(60);
    expect(before - seen()).toBeCloseTo(20, 5);
  });

  test('a block that unfolds under the end takes a stroke back gently', async () => {
    await openFiche([aFiche({}, fifteen())], accepted);
    const end = await layOutParts({ after: 40 });
    await scrollTo(end);
    expect(drawnUnder()[14]).toBe(1);

    await fireEvent(
      screen.getByTestId('fiche-scroll'),
      'contentSizeChange',
      402,
      end + VISIBLE + 400,
    );
    const goes: number[] = [];
    for (let image = 0; image < 25; image += 1) {
      await advance(16);
      goes.push(drawnUnder()[14]!);
    }
    expect(goes).toEqual(goes.toSorted((one, other) => other - one));
    expect(new Set(goes).size).toBeGreaterThan(5);
    // Its title is a little over the bottom of the screen, where a stroke has just started.
    expect(goes.at(-1)).toBeLessThan(0.3);
    expect(goes.at(-1)).toBe(goes.at(-3));
  });

  test('« Pas à pas » stays level with its title', async () => {
    await openFiche([aFiche({}, recipeExample())], accepted);
    const stroke = within(screen.getByTestId('fiche-anchor-steps')).getByTestId(
      'ink-stroke',
      hidden,
    );

    const { height, marginTop } = styleOf(stroke);
    expect(styleOf(stroke.parent!.parent!).paddingTop).toBe(Number(height) + Number(marginTop));
  });

  test.each([
    ['begun', inProgress(0.4)],
    ['« Lu »', { read_status: 'read', read_progress: 1, read_at: '2026-11-25T08:00:00Z' }],
    ['opened a moment ago', {}],
  ] as const)(
    'A fiche opened again draws its strokes, and takes them back: %s',
    async (name, reading) => {
      await openFiche([aFiche(reading, fifteen())], accepted);
      if (name === 'opened a moment ago') {
        await goBack();
        await press(inLibraryList().getByTestId('item-row'));
      }
      // Never seen whole, then going back.
      expect([...drawnUnder(), ...dotsUnder()]).toEqual(Array(30).fill(0));
      const end = await layOutParts();
      const third = () => [drawnUnder()[3], dotsUnder()[3]];
      const halfway = TEMPLATE + 3 * APART - 0.66 * VISIBLE;

      expect(third()).toEqual([0, 0]);
      for (let pass = 0; pass < 2; pass += 1) {
        await scrollTo(halfway);
        expect(third()).toEqual([expect.closeTo(0.5, 5), 0]);
        await scrollTo(end);
        expect([...drawnUnder(), ...dotsUnder()]).toEqual(Array(30).fill(1));
        await scrollTo(halfway);
        expect(third()).toEqual([expect.closeTo(0.5, 5), 0]);
        await scrollTo(0);
        expect(third()).toEqual([0, 0]);
      }
      // They alone: no title comes out of a line, no section is hidden, no text is pale.
      expect(parts().map(headingOf).flatMap(aroundTitle)).toEqual([]);
      expect(parts().every((part) => part.props.jestAnimatedStyle === undefined)).toBe(true);
      expect(screen.queryAllByTestId('inked', hidden)).toEqual([]);
    },
  );

  test('Where nothing enters, the stroke is whole and still', async () => {
    // A page that draws none: `ui/art/InkStroke.test.tsx`.
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openFiche([aFiche({}, fifteen())], accepted);
    expect(strokes().length).toBeGreaterThanOrEqual(15);
    const still = (one: Host) => strokeDrawn(one) === null && dotDrawn(one) === null;
    // From the first drawing, before iOS lays anything out.
    expect(strokes().every(still)).toBe(true);
    const end = await layOutParts();
    for (const distance of [0, end / 3, end, 0]) {
      await scrollTo(distance);
      expect(strokes().every(still)).toBe(true);
    }
  });

  test('a heading inside a section has none', async () => {
    const recipe = recipeExample();
    const ingredients = recipe.ingredients.map((one, index) => ({
      ...one,
      group: index < 2 ? 'Pour les pâtes' : 'Pour la sauce',
    }));
    await openFiche([aFiche({}, { ...recipe, ingredients })], accepted);
    const part = within(screen.getByTestId('fiche-anchor-ingredients'));

    expect(part.getAllByRole('header')).toHaveLength(3);
    expect(part.getAllByTestId('ink-stroke', hidden)).toHaveLength(1);
  });

  test('VoiceOver does not meet the stroke', async () => {
    await openFiche([aFiche()], accepted);

    expect(strokes().length).toBeGreaterThan(3);
    expect(screen.queryAllByTestId('ink-stroke')).toEqual([]);
    for (const part of parts()) {
      const names = within(part)
        .getAllByRole('header')
        .map((title) => String(title.children[0]));
      expect(new Set(names).size).toBe(names.length);
    }
  });

  test('The scroll draws no stroke again', async () => {
    const drawings = jest.mocked(inkStroke.InkStroke).mockClear();
    await openFiche([aFiche({}, fifteen())], accepted);
    const end = await layOutParts();
    expect(drawings.mock.calls.length).toBeGreaterThanOrEqual(15);
    await scrollFiche(-IPHONE.headerHeight + 1);
    drawings.mockClear();

    // Each wave, then each dot: whole or not started, nothing is written over it.
    const read = () => [
      ...strokes().map((stroke) => [strokeDrawn(stroke), strokeWrites(stroke)] as const),
      ...strokes().map((stroke) => [dotDrawn(stroke), [dotWrites(stroke)]] as const),
    ];
    let before = read();
    let written = 0;
    // From the first image that moves: at rest, a dot may be on its way.
    for (let distance = 60; distance <= end; distance += 60) {
      await scrollTo(distance, 50);
      const now = read();
      now.forEach(([drawnNow, writes], index) => {
        const [drawnBefore, those] = before[index]!;
        if (drawnNow === drawnBefore) {
          expect([0, 1, null]).toContain(drawnNow);
          writes.forEach((write, view) => expect(write).toBe(those[view]));
        } else {
          written += 1;
        }
      });
      before = now;
    }

    expect(written).toBeGreaterThan(14);
    expect([drawnUnder(), dotsUnder()]).toEqual([Array(15).fill(1), Array(15).fill(1)]);
    expect(drawings).not.toHaveBeenCalled();
  });
});
