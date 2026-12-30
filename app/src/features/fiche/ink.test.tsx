// The paragraphs of a fiche that take their ink as they are reached, and what is under it, that enters as
// its sections do (living-fiche design D1 to D5), on the app's real routes and the real engine of
// Reanimated. How a paragraph takes it is proven on the brick: `ui/motion/Inked.test.tsx`.
import { AccessibilityInfo, ScrollView, StyleSheet } from 'react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { resetSettings } from '@/testing/settings';
import { strokeDrawn, titleBelow } from '@/testing/title';
// What moves here, before the app, whose test library puts the mock of Reanimated back for what is
// loaded after it. Aujourd'hui, under the other tab, has strokes too.
import '@/features/today/usePageScroll';
import '@/ui/art/InkStroke';
import '@/ui/motion/Entrance';
import '@/ui/motion/Inked';
import '@/ui/motion/InkFall';
import '@/ui/motion/scroll';
import '@/ui/Title';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import {
  anAnalysedItem,
  EXAMPLES,
  genericExample,
  openFiche,
  plain,
  tipExample,
  turnPage,
} from '@/features/fiche/__fixtures__/fiche';
import {
  aComparison,
  anItem,
  aSearch,
  aWebSupplement,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { copyWithBlock, itemCard, showReview } from '@/features/review/__fixtures__/review';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  allTexts,
  ficheProgress,
  goBack,
  inLibraryList,
  layOutFiche,
  layOutSections,
  press,
  screenText,
  scrollCommands,
  scrollFiche,
  settle,
  textOf,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import * as ink from '@/ui/motion/ink';

jest.unmock('react-native-reanimated');

jest.mock('@/ui/motion/ink', () => {
  const actual = jest.requireActual<typeof ink>('@/ui/motion/ink');
  return { ...actual, inkOf: jest.fn(actual.inkOf), reachedOf: jest.fn(actual.reachedOf) };
});

const IPHONE = { height: 874, headerHeight: 116, tabBarHeight: 83 };
/** Where the template starts, how far apart its parts are, and what shows between the bars. */
const [TEMPLATE, APART, VISIBLE] = [200, 600, 874 - 116 - 83];
const TITLE = 'Conférence Go';
const hidden = { includeHiddenElements: true };

const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};
const aFiche = (fiche: unknown, overrides: Partial<Item> = {}) =>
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

type Host = ReturnType<typeof screen.getByTestId>;

/** The scroll as iOS tells it to Reanimated, `ms` after the last one: `distance` from the top. */
let scroll: ReturnType<typeof followNativeScroll>;
const scrollTo = (distance: number, ms?: number) => scroll(distance - IPHONE.headerHeight, ms);
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

const template = () => screen.getByTestId('fiche-template');
const paragraphs = (root: Host = screen.getByTestId('fiche-scroll')) =>
  root.queryAll((view) => view.props.testID === 'inked');
const inks = (root?: Host) => paragraphs(root).map((view) => drawnStyle(view).opacity);
const isPale = (opacity: number | undefined) => opacity !== undefined && opacity < 1;

const layoutOf = (y: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y, width: 370, height } },
});

/** One of the two views between a `FoldedPart` and what it holds. */
const isInFold = (view: Host) =>
  [view.parent, view.parent?.parent].some((one) => one?.props.testID === 'fold-part');

/**
 * The views between a paragraph and the part it is in that tell nobody where they are: its place would be
 * wrong, and its ink would come too early.
 */
const lostAround = (paragraph: Host) => {
  const lost: string[] = [];
  for (let view = paragraph.parent; view !== null; view = view.parent) {
    if (/^fiche-(anchor-.*|template)$/.test(String(view.props.testID))) {
      return lost;
    }
    // What a `Fold` holds is always at its top: the fold alone tells where it is.
    if (view.props.onLayout === undefined && !isInFold(view)) {
      lost.push(String(view.props.testID ?? view.type));
    }
  }
  throw new Error('A paragraph is in no part');
};

/** Lays out what is in a part: its columns at its top, its paragraphs one under the other. */
async function layOutParagraphs(part: Host): Promise<void> {
  const laid = new Set<Host>();
  for (const [rank, paragraph] of paragraphs(part).entries()) {
    for (let view = paragraph.parent; view !== null && view !== part; view = view.parent) {
      if (view.props.onLayout !== undefined && !laid.has(view)) {
        laid.add(view);
        await fireEvent(view, 'layout', layoutOf(0, 400));
      }
    }
    await fireEvent(paragraph, 'layout', layoutOf(40 + 60 * rank, 50));
  }
}

const anchors = (root: Host) => root.queryAll((view) => /^fiche-anchor-/.test(view.props.testID));
const keyOf = (part: Host) => String(part.props.testID).replace('fiche-anchor-', '');

/** The `FoldedPart` a block is in, null without one: it is then what is in the column. */
const foldAround = (block: Host): Host | null => {
  for (let view = block.parent; view !== null; view = view.parent) {
    if (view.props.testID === 'fold-part') {
      return view;
    }
  }
  return null;
};

/** A part of the template every 600 points, then what is under it. How far the fiche is at its end. */
async function layOutAll(): Promise<number> {
  const inside = anchors(template());
  const under = screen
    .getByTestId('fiche-scroll')
    .queryAll((view) =>
      /^fiche-(anchor-(search|comparison|web|related|annotations|note)|noted|original)$/.test(
        String(view.props.testID),
      ),
    );
  const bottom = TEMPLATE + inside.length * APART;
  const contentHeight = bottom + under.length * APART;
  await layOutFiche({ templateTop: TEMPLATE, templateBottom: bottom, ...IPHONE });
  await layOutSections(
    Object.fromEntries(inside.map((part, index) => [keyOf(part), index * APART])),
    { contentHeight },
  );
  for (const [index, block] of under.entries()) {
    const fold = foldAround(block);
    const place = layoutOf(bottom + index * APART, 400);
    await fireEvent(fold ?? block, 'layout', place);
    if (fold !== null) {
      await fireEvent(block, 'layout', layoutOf(0, 400));
    }
  }
  for (const part of [...inside, ...under]) {
    await layOutParagraphs(part);
  }
  await advance(50);
  return contentHeight - VISIBLE;
}

/** A finger takes the fiche, then goes from the top to the end, or from one place to another. */
async function goDown(from: number, to: number): Promise<void> {
  await fireEvent(screen.getByTestId('fiche-scroll'), 'scrollBeginDrag');
  for (let distance = from; distance < to; distance += 40) {
    await scrollTo(distance, 60);
  }
  await scrollTo(to, 60);
  await advance(600);
}

beforeEach(() => {
  resetSettings();
  scroll = followNativeScroll();
  jest.mocked(ink.inkOf).mockClear();
  jest.mocked(ink.reachedOf).mockClear();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('A paragraph of a fiche takes its ink the first time it is reached', () => {
  /** The unknown one nests a list, an object and a block of code. */
  const unknown = {
    template: 'podcast',
    resume: 'Un épisode sur les marées.',
    minutes: 42,
    reperes: ['Le début', 'La fin'],
    chapitres: [{ titre: 'Le port', notes: ['Marée haute', 'Marée basse'] }, 'Sans titre'],
    extrait: { language: 'sh', code: 'maree --port', caption: 'Au port' },
    rien: null,
    vide: [],
  };
  test.each([...Object.entries(EXAMPLES), ['unknown', unknown]] as [string, unknown][])(
    'Every template has paragraphs that take their ink: %s',
    async (_, fiche) => {
      const texts = () => screenText(template());
      await openFiche([aFiche(fiche, inProgress(0.4))], accepted);
      const whole = texts();
      expect(paragraphs()).toEqual([]);
      const height = template().children.length;
      await tearDown();

      scroll = followNativeScroll();
      await openFiche([aFiche(fiche)], accepted);
      expect(texts()).toBe(whole);
      expect(template().children).toHaveLength(height);
      expect(paragraphs(template()).length).toBeGreaterThan(0);
      expect(paragraphs(template()).flatMap(lostAround)).toEqual([]);

      // Not in one: the first screen, that arrives, the titles and the controls.
      const inked = new Set(paragraphs(template()).flatMap((one) => allTexts(one)));
      const isIn = (text: Host, wanted: (view: Host) => boolean) => {
        for (let view: Host | null = text; view !== null; view = view.parent) {
          if (wanted(view)) {
            return true;
          }
        }
        return false;
      };
      const left = allTexts(template()).filter(
        (text) =>
          !inked.has(text) &&
          !isIn(
            text,
            ({ props: { testID, accessibilityRole: role } }) =>
              role === 'header' ||
              role === 'button' ||
              /^fiche-(lead|facts|portions|version)$/.test(String(testID)),
          ),
      );
      expect(left.map(textOf)).toEqual([]);
    },
  );

  test('A paragraph of a fiche waits pale, then has its ink once reached', async () => {
    await openFiche([aFiche(EXAMPLES.tech_article)], accepted);
    const end = await layOutAll();
    const parts = anchors(template());
    // The first part is 200 points down, of 675 that show.
    expect(inks(parts[0]).some(isPale)).toBe(false);
    for (const part of parts.slice(1)) {
      expect(inks(part).every(isPale)).toBe(true);
    }

    const second = TEMPLATE + APART - VISIBLE;
    await goDown(0, second + 350);
    expect(inks(parts[1])).toEqual(inks(parts[1]).map(() => 1));
    expect(inks(parts[2]).every(isPale)).toBe(true);
    await goDown(second + 350, end);
    expect(inks().some(isPale)).toBe(false);
  });

  test('A scroll made by the fiche leaves no paragraph pale', async () => {
    const headings = ['Contexte', 'Réglages', 'Pièges', 'Mesures'];
    const sections = headings.map((heading) => ({ heading, body: `Le texte de ${heading}.` }));
    await openFiche([aFiche({ ...genericExample(), sections, key_points: [] })], accepted);
    await layOutAll();
    expect(inks().filter(isPale).length).toBeGreaterThanOrEqual(3);
    const atTheScroll: boolean[] = [];
    const { scrollTo: command } = (
      ScrollView as unknown as { prototype: { scrollTo: jest.Mock<void, [unknown]> } }
    ).prototype;
    command.mockImplementation(() => {
      jest.advanceTimersByTime(16);
      atTheScroll.push(inks().some(isPale));
    });

    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    const sheet = within(screen.getByTestId('contents-scroll'));
    await press(sheet.getByRole('button', { name: /^Mesures/ }));
    await settle();
    command.mockReset();

    expect(atTheScroll).toEqual([false]);
  });

  test('A fiche already read has all its ink', async () => {
    const item = aFiche(EXAMPLES.tech_article, inProgress(0.4));
    await openFiche([item], accepted);
    const read = await layOutAll();
    await goDown(0, read);
    expect(paragraphs()).toEqual([]);
    await tearDown();

    // Never read, and opened a moment ago.
    scroll = followNativeScroll();
    await openFiche([aFiche(EXAMPLES.tech_article)], accepted);
    expect(paragraphs().length).toBeGreaterThan(0);
    await goBack();
    await settle();
    jest.mocked(ink.inkOf).mockClear();
    jest.mocked(ink.reachedOf).mockClear();
    await press(inLibraryList().getByRole('button', { name: new RegExp(`^${TITLE}`) }));
    await settle();
    const again = await layOutAll();
    await goDown(0, again);
    expect(paragraphs()).toEqual([]);
    expect(ink.inkOf).not.toHaveBeenCalled();
    expect(ink.reachedOf).not.toHaveBeenCalled();
  });
});

describe('The first screen of a fiche arrives once', () => {
  const veil = () => screen.queryByTestId('ink-veil', hidden);

  test('The essential takes its ink from its first line to its last', async () => {
    const item = aFiche(tipExample());
    await openFiche([item], accepted);
    expect(givenAnimation(veil()!)).toMatchObject({ animationDuration: 620 });
    // One text all along, that can be selected and read.
    const lead = within(screen.getByTestId('fiche-lead'));
    const essential = lead.getByText(plain(tipExample().tip));
    expect(essential.props.selectable).toBe(true);
    await goBack();
    await settle();

    await press(inLibraryList().getByRole('button', { name: new RegExp(`^${TITLE}`) }));
    await settle();
    expect(screen.getByTestId('fiche-lead')).toBeVisible();
    expect(veil()).toBeNull();
    await tearDown();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openFiche([aFiche(tipExample())], accepted);
    expect(veil()).toBeNull();
    await tearDown();
    resetSettings();

    // From the review, whose zoom brings the first screen itself.
    const asked = aFiche(tipExample());
    await showReview(aReview({ items: [asked] }), { content: copyWithBlock({ items: [asked] }) });
    await press(itemCard()!);
    await settle();
    expect(screen.getByTestId('fiche-lead')).toBeVisible();
    expect(veil()).toBeNull();
  });
});

describe('What is under a fiche comes as its sections do', () => {
  const other = () => anAnalysedItem(genericExample(), { title: 'Parlotte, dictée vocale' });
  /** With all there can be under a fiche. */
  function withAll(overrides: Partial<Item> = {}): Item[] {
    const linked = other();
    return [
      aFiche(genericExample(), {
        requests: [
          aSearch(),
          aComparison([
            { item_id: linked.id, rows: [{ aspect: 'Taille', here: '40 Mo', other: '1,2 Go' }] },
          ]),
        ],
        web_supplement: aWebSupplement(),
        related: [{ item_id: linked.id, relation: 'completed_by', adds: 'Donne la commande.' }],
        annotations: 'À relire en mars.',
        user_note: 'Vu chez Paul.',
        ...overrides,
      }),
      linked,
    ];
  }
  const BLOCKS = ['search', 'comparison', 'web', 'related', 'annotations', 'note'];
  const block = (key: string) => screen.getByTestId(`fiche-anchor-${key}`);
  const TITLED = [
    ...BLOCKS.slice(0, 4).map((key) => `fiche-anchor-${key}`),
    'fiche-noted',
    'fiche-original',
  ];
  /** How far below its place the title of a block is, and how much of its stroke is drawn. */
  const titleOf = (testID: string) => {
    const root = within(screen.getByTestId(testID));
    const [text] = allTexts(screen.getByTestId(testID));
    return { below: titleBelow(text!), drawn: strokeDrawn(root.getByTestId('ink-stroke', hidden)) };
  };

  test('The blocks under a fiche enter when the scroll reaches them', async () => {
    await openFiche(withAll(), accepted);
    const end = await layOutAll();
    for (const key of BLOCKS) {
      expect(drawnStyle(block(key)).opacity).toBe(0);
      expect(inks(block(key)).length).toBeGreaterThan(0);
      expect(inks(block(key)).every(isPale)).toBe(true);
      expect(paragraphs(block(key)).flatMap(lostAround)).toEqual([]);
    }
    for (const testID of TITLED) {
      expect(titleOf(testID)).toEqual({ below: 1, drawn: 0 });
    }

    /** How often each block was seen on its way. */
    const seen = Object.fromEntries(BLOCKS.map((key) => [key, [] as number[]]));
    await fireEvent(screen.getByTestId('fiche-scroll'), 'scrollBeginDrag');
    for (let distance = 0; distance <= end; distance += 20) {
      await scrollTo(distance, 30);
      BLOCKS.forEach((key) => seen[key]!.push(drawnStyle(block(key)).opacity!));
    }
    await scrollTo(end);
    await advance(600);

    for (const key of BLOCKS) {
      expect(seen[key]!.some((opacity) => opacity > 0 && opacity < 1)).toBe(true);
      expect(seen[key]).toEqual(seen[key]!.toSorted((one, next) => one - next));
      expect(drawnStyle(block(key)).opacity).toBe(1);
      expect(inks(block(key)).some(isPale)).toBe(false);
    }
    for (const testID of TITLED) {
      expect(titleOf(testID)).toEqual({ below: 0, drawn: 1 });
    }
  });

  test('an item without a fiche has the strokes of its titles drawn by the scroll', async () => {
    const captured = anItem({
      title: TITLE,
      status: 'extracted',
      annotations: 'À relire en mars.',
      user_note: 'Vu chez Paul.',
    });
    await openFiche([captured], accepted);
    const page = screen.getByTestId('fiche-scroll');
    await fireEvent(page, 'layout', layoutOf(0, IPHONE.height));
    await fireEvent(page, 'contentSizeChange', 402, 2_000);
    await fireEvent(screen.getByTestId('fiche-noted'), 'layout', layoutOf(300, 40));
    await fireEvent(screen.getByTestId('fiche-original'), 'layout', layoutOf(1_500, 40));
    await advance(50);
    expect(titleOf('fiche-noted')).toEqual({ below: 0, drawn: 1 });
    expect(titleOf('fiche-original')).toEqual({ below: 1, drawn: 0 });

    await goDown(0, 2_000 - VISIBLE);
    expect(titleOf('fiche-original')).toEqual({ below: 0, drawn: 1 });
  });

  test('A block that a sync brings while the user reads is simply there', async () => {
    const [item, linked] = withAll({ web_supplement: null }) as [Item, Item];
    const app = await openFiche([item, linked], accepted);
    await layOutAll();
    await scrollFiche(100);

    await app.syncs({ items: [{ ...item, web_supplement: aWebSupplement() }] });
    await fireEvent(block('web'), 'layout', layoutOf(9_000, 400));
    await layOutParagraphs(block('web'));
    await advance(50);

    expect(drawnStyle(block('web')).opacity).toBe(1);
    expect(titleOf('fiche-anchor-web').below).toBe(0);
    expect(inks(block('web')).length).toBeGreaterThan(0);
    expect(inks(block('web')).some(isPale)).toBe(false);
  });

  test('What is under a fiche does not change its reading', async () => {
    const sections = ['Contexte', 'Réglages', 'Pièges', 'Mesures'].map((heading) => ({
      heading,
      body: `Le texte de ${heading}.`,
    }));
    const fiche = { ...genericExample(), sections, key_points: [] };
    const read: unknown[] = [];
    for (const items of [[aFiche(fiche)], withAll({ fiche })]) {
      scroll = followNativeScroll();
      await openFiche(items, accepted);
      await layOutAll();
      const bottom = TEMPLATE + anchors(template()).length * APART;
      const at = async (part: number) => {
        const y = part * (bottom - VISIBLE) - IPHONE.headerHeight;
        await scrollFiche(y, { height: IPHONE.height });
        return ficheProgress();
      };
      read.push([await at(0.5), await at(1)]);
      if (items.length > 1) {
        // Each line goes as far above its block as above a section of the template.
        const lines = ['Mesures', 'Cherché à ta', 'Comparé à ta', 'Trouvé sur', 'Dans tes autres'];
        const gone: number[] = [];
        for (const line of lines) {
          await press(screen.getByRole('button', { name: /^Sommaire, / }));
          scrollCommands();
          const sheet = within(screen.getByTestId('contents-scroll'));
          await press(sheet.getByRole('button', { name: new RegExp(`^${line}`) }));
          await settle();
          gone.push((scrollCommands() as { y: number }[])[0]!.y);
        }
        const places = [3, 4, 5, 6, 7].map((rank) => TEMPLATE + rank * APART);
        expect(gone.map((y, rank) => places[rank]! - y)).toEqual(
          lines.map(() => places[0]! - gone[0]!),
        );
      }
      await tearDown();
    }
    expect(read[1]).toEqual(read[0]);
    expect(read[0]).toEqual([50, 100]);
  });

  test('In a fiche already read they are simply there, their strokes following the scroll', async () => {
    await openFiche(withAll(inProgress(0.4)), accepted);
    const end = await layOutAll();

    for (const [distance, drawn] of [
      [0, 0],
      [end, 1],
      [0, 0],
    ] as const) {
      await scrollTo(distance, 30);
      for (const testID of TITLED) {
        expect(titleOf(testID)).toEqual({ below: null, drawn });
      }
    }
    expect(paragraphs()).toEqual([]);
    expect(StyleSheet.flatten(block('web').props.style)).not.toHaveProperty('opacity');
  });
});

describe('The name of a step is underlined each time its page is shown', () => {
  test.each(['recipe', 'tutorial'] as const)(
    'The text of a step does not wait: %s',
    async (template) => {
      await openFiche([aFiche(EXAMPLES[template])], accepted);
      expect(paragraphs(screen.getByTestId('fiche-template')).length).toBeGreaterThan(0);

      await press(within(screen.getByTestId('fiche-template')).getAllByText(/^Pas à pas$/)[0]!);
      const mode = screen.getByTestId('step-mode');
      const turns = () => within(mode).queryByRole('button', { name: 'Suivante' });
      for (let page = 0; turns() !== null; page += 1) {
        expect(page).toBeLessThan(20);
        expect(paragraphs(mode)).toEqual([]);
        expect(within(mode).queryAllByTestId('stroke-frame', hidden)).toEqual([]);
        await turnPage('Suivante');
      }
      expect(paragraphs(mode)).toEqual([]);
    },
  );
});
