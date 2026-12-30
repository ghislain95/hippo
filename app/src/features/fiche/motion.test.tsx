// What moves in a fiche, and what never does (RG-76, RG-149, fiche-redesign design D6), on the app's
// real routes. They run on the mock of Reanimated: the movements themselves are proven on the bricks,
// `ui/motion/{scroll,Reveal,Entrance}.test.tsx` and `features/covers/FicheCover.test.tsx`.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, ScrollView } from 'react-native';

import {
  anAnalysedItem,
  genericExample,
  openFiche,
  placeExample,
  recipeExample,
} from '@/features/fiche/__fixtures__/fiche';
import { aCover, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { copyWithBlock, itemCard, showReview } from '@/features/review/__fixtures__/review';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  chooseInMenu,
  goBack,
  grownScreens,
  inLibraryList,
  inTab,
  layOutFiche,
  layOutSections,
  openList,
  press,
  renderApp,
  scrollCommands,
  scrollFiche,
  settle,
  styleOf,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import type * as RevealModule from '@/ui/motion/Reveal';
import type * as ScrollModule from '@/ui/motion/scroll';
import tokens from '@/ui/theme/tokens.json';

import { announceChoice } from './contentsChoice';

type Placed = Parameters<RevealModule.Reveals['placed']>;

/** What the fiche tells the parts it shows, in the order it does, and its own scrolls. */
const mockTold: string[] = [];
const mockSettled = jest.fn();
const mockAreas: unknown[] = [];
/** The parts laid out, each with where it is in its column. */
const mockParts = new Map<Placed[0], Placed[1]>();
/** How far the fiche is pulled below its rest when it is drawn: jest sends nothing to the UI thread. */
let mockPulled = 0;

jest.mock('@/ui/motion/Reveal', () => {
  const actual = jest.requireActual<typeof RevealModule>('@/ui/motion/Reveal');
  const { useMemo } = jest.requireActual<typeof import('react')>('react');
  return {
    ...actual,
    useReveals: (...args: Parameters<typeof actual.useReveals>) => {
      const reveals = actual.useReveals(...args);
      return useMemo(
        () => ({
          ...reveals,
          placed: (...[part, place, column]: Placed) => {
            mockParts.set(part, place);
            reveals.placed(part, place, column);
          },
          measure: (area: RevealModule.VisibleArea) => {
            mockAreas.push(area);
            reveals.measure(area);
          },
          touch: () => {
            mockTold.push('touch');
            reveals.touch();
          },
          stopped: (distance: number) => {
            mockTold.push(`stopped at ${distance}`);
            reveals.stopped(distance);
          },
          settle: () => {
            mockTold.push('settle');
            mockSettled();
            reveals.settle();
          },
        }),
        [reveals],
      );
    },
  };
});

jest.mock('@/ui/motion/scroll', () => {
  const actual = jest.requireActual<typeof ScrollModule>('@/ui/motion/scroll');
  return {
    ...actual,
    useFollowedScroll: (...args: Parameters<typeof actual.useFollowedScroll>) => ({
      ...actual.useFollowedScroll(...args),
      position: { get: () => -mockPulled },
      take: () => {
        mockTold.push('taken by a finger');
      },
    }),
  };
});

const IPHONE = { height: 874, headerHeight: 116, tabBarHeight: 83 };
const hidden = { includeHiddenElements: true };

const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

const SIX = ['Contexte', 'Installation', 'Réglages', 'Pièges', 'Mesures', 'Suite'];
const sixSections = () => ({
  ...genericExample(),
  sections: SIX.map((heading) => ({ heading, body: `Le texte de ${heading}.` })),
  key_points: [],
});
const TITLE = 'Conférence Go';
const toRead = { read_status: 'to_read', read_progress: 0 } as const;
const inProgress = (read_progress: number) =>
  ({
    read_status: 'in_progress',
    read_progress,
    read_progress_at: '2026-12-01T08:00:00Z',
  }) as const;
const aFiche = (fiche: unknown, overrides: Partial<Item> = {}) =>
  anAnalysedItem(fiche, { title: TITLE, ...toRead, ...overrides });

/** A section 600 points below the one before, in a fiche whose template starts 200 points down. */
async function layOutSix(): Promise<void> {
  await layOutFiche({ templateBottom: 4_000, templateTop: 200, ...IPHONE });
  await layOutSections(
    { ...Object.fromEntries(SIX.map((_, index) => [`section:${index}`, index * 600])) },
    { contentHeight: 5_000 },
  );
}

/** Where the parts that wait for the scroll are in their column. */
const waiting = () => [...mockParts].filter(([{ waits }]) => waits.get()).map(([, { y }]) => y);

/** What arrives with the fiche: the wait of its turn, in milliseconds; null for what is there. */
const arrivalOf = (testID: string) => {
  const { animationName, animationDelay } = styleOf(screen.getByTestId(testID));
  return animationName === undefined ? null : animationDelay;
};
/** Nothing of the fiche waits for the scroll, nor even listens to it. */
const expectStillSections = () => {
  expect(screen.getAllByTestId(/^fiche-anchor-section:/).length).toBeGreaterThan(0);
  expect(mockParts.size).toBe(0);
};
const ARRIVING = ['fiche-header', 'fiche-origin', 'fiche-lead'];

/** What the fiche told its parts since the last call. */
const told = () => mockTold.splice(0);

async function openFromTheReview(item: Item): Promise<void> {
  await showReview(aReview({ items: [item] }), { content: copyWithBlock({ items: [item] }) });
  await press(itemCard()!);
  await settle();
}

beforeEach(() => {
  mockTold.length = 0;
  mockAreas.length = 0;
  mockParts.clear();
  mockPulled = 0;
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('The cover of a fiche fills the width and follows the scroll', () => {
  const link = () => aFiche(genericExample(), { cover: aCover('C1') });
  const frame = () => styleOf(screen.getByTestId('cover', hidden));

  test('the cover is as wide as the screen, right under the native bar', async () => {
    await openFiche([link()], accepted);

    const { lg } = tokens.spacing;
    expect(styleOf(screen.getByTestId('fiche-scroll'))).not.toHaveProperty('padding');
    // Over the margins of the content, on three sides, with no corner cut.
    // A height, never a ratio: beside the margin above, a ratio makes it wider than the screen.
    const height = Dimensions.get('window').width / (16 / 9);
    expect(frame()).toMatchObject({ marginTop: -lg, marginHorizontal: -lg, height });
    expect(frame()).not.toHaveProperty('borderRadius');
  });

  test('A fiche opened from a card of the review does not stretch its cover', async () => {
    mockPulled = 50;
    await openFiche([link()], accepted);
    const cut = () => styleOf(screen.getByTestId('cover-frame', hidden));
    const [{ scale }] = cut().transform as [{ scale: number }];
    expect(scale).toBeGreaterThan(1);
    await tearDown();

    await openFromTheReview(link());

    expect(screen.getByTestId('fiche-review-bar')).toBeVisible();
    expect(cut()).not.toHaveProperty('transform');
  });

  test('A fiche opened from « Reprendre la lecture » does not stretch its cover', async () => {
    mockPulled = 50;
    const item = aFiche(genericExample(), { ...inProgress(0.45), cover: aCover('C1') });
    await openFiche([item], accepted);
    const cut = () => styleOf(screen.getByTestId('cover-frame', hidden));
    expect(cut()).toHaveProperty('transform');
    await tearDown();

    await renderApp({ ...accepted, content: { items: [item] } });
    await press(inTab('today').getByRole('button', { name: /^Reprendre la lecture/ }));
    await settle();

    expect(screen.getByRole('header', { name: TITLE })).toBeVisible();
    expect(cut()).not.toHaveProperty('transform');
    // The bar of the review is the review's alone.
    expect(screen.queryByTestId('fiche-review-bar')).toBeNull();
  });

  test('The cover still stretches in a fiche opened by a push', async () => {
    mockPulled = 50;
    const cut = () => styleOf(screen.getByTestId('cover-frame', hidden));
    // The last one is the newest, in front of the pile; opened, it leaves its place to the one before.
    const [listed, chosen, touched] = ['Un', 'Deux', 'Trois'].map((title) =>
      aFiche(genericExample(), { title, cover: aCover('C1') }),
    );
    const app = await renderApp({ ...accepted, content: { items: [touched!, chosen!, listed!] } });

    await press(inTab('today').getByRole('button', { name: /^Trois, / }));
    expect(app.pathname()).toBe(`/item/${touched!.id}`);
    expect(cut()).not.toHaveProperty('transform');
    await goBack();

    await chooseInMenu('Deux', 'Ouvrir');
    expect(app.pathname()).toBe(`/item/${chosen!.id}`);
    expect(cut()).toHaveProperty('transform');
    await goBack();

    await openList({ kind: 'all' });
    await press(inLibraryList().getByRole('button', { name: /^Un, / }));
    expect(app.pathname()).toBe(`/item/${listed!.id}`);
    expect(cut()).toHaveProperty('transform');
    expect(grownScreens()).toEqual([`/item/${touched!.id}`]);
  });
});

describe('The first screen of a fiche arrives once', () => {
  test('The first screen arrives in turn', async () => {
    await openFiche([aFiche(placeExample())], accepted);

    expect(ARRIVING.map(arrivalOf)).toEqual([0, 0, 60]);
    expect(arrivalOf('fiche-facts')).toBe(120);
    for (const testID of [...ARRIVING, 'fiche-facts']) {
      expect(styleOf(screen.getByTestId(testID))).toMatchObject({
        animationName: { from: { opacity: 0, transform: [{ translateY: 24 }] } },
        animationDuration: 400,
      });
    }
    // Nothing is missing if the movement does not start.
    expect(screen.getByRole('header', { name: TITLE })).toBeVisible();
    expect(screen.getByTestId('fiche-lead')).toBeVisible();
  });

  test('the portions of a recipe hold the place of the essential', async () => {
    await openFiche([aFiche(recipeExample())], accepted);

    expect(arrivalOf('fiche-portions')).toBe(60);
    expect(arrivalOf('fiche-facts')).toBe(120);
  });

  test.each([
    ['in progress', inProgress(0.4)],
    // By hand, from the menu: its position stays where it was.
    [
      'marked as read',
      { read_status: 'read', read_progress: 0, read_at: '2026-11-25T08:00:00Z' } as const,
    ],
  ])('A fiche already read does not arrive again: %s', async (_status, reading) => {
    await openFiche([aFiche(sixSections(), reading)], accepted);
    await layOutSix();

    expect(ARRIVING.map(arrivalOf)).toEqual([null, null, null]);
    expectStillSections();
  });

  test('A fiche already read does not arrive again: read a moment ago', async () => {
    // What is recorded stays in the queue: the server of the tests does not hold it.
    await openFiche([aFiche(sixSections())], {
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    expect(arrivalOf('fiche-header')).toBe(0);
    await layOutSix();
    // 40 % of what can be scrolled: 4 000 points, less the 675 that show.
    await scrollFiche(-116 + 0.4 * (4_000 - 675), { height: IPHONE.height });
    await goBack();
    mockParts.clear();

    await press(inLibraryList().getByTestId('item-row'));
    await layOutSix();

    expect(screen.getByRole('button', { name: 'Reprendre à 40 %' })).toBeVisible();
    expect(arrivalOf('fiche-header')).toBeNull();
    expectStillSections();
  });

  test('A fiche already read does not arrive again: left at once a moment ago', async () => {
    await openFiche([aFiche(sixSections())], accepted);
    expect(arrivalOf('fiche-header')).toBe(0);
    await goBack();
    mockParts.clear();

    await press(inLibraryList().getByTestId('item-row'));
    await layOutSix();

    expect(ARRIVING.map(arrivalOf)).toEqual([null, null, null]);
    expectStillSections();
  });

  // Opened before the app started and left at its top: read, but nothing of it is known.
  test('a fiche opened before, never scrolled, arrives', async () => {
    await openFiche([aFiche(sixSections(), inProgress(0))], accepted);

    expect(ARRIVING.map(arrivalOf)).toEqual([0, 0, 60]);
  });

  test('A fiche never read arrives as its card grows', async () => {
    const [newest, ...recent] = [5, 4, 3, 2, 1].map((day) =>
      aFiche(sixSections(), { title: `Élément ${day}`, created_at: `2026-12-0${day}T07:00:00Z` }),
    );
    const forgotten = aFiche(sixSections(), {
      title: 'Le vocabulaire des nuages',
      created_at: '2026-09-01T08:00:00Z',
    });
    await renderApp({
      ...accepted,
      now: '2026-12-07T09:00:00+01:00',
      content: { items: [newest!, ...recent, forgotten] },
    });
    const today = () => inTab('today');
    const opened = [
      ['Le vocabulaire des nuages', () => today().getByTestId('forgotten-card')],
      ['Élément 5', () => today().getByRole('button', { name: /^Élément 5, / })],
    ] as const;

    for (const [title, card] of opened) {
      mockParts.clear();
      await press(card());
      await settle();
      await layOutSix();

      expect(screen.getByRole('header', { name: title })).toBeVisible();
      expect(ARRIVING.map(arrivalOf)).toEqual([0, 0, 60]);
      // What is below the fold still enters when the scroll reaches it.
      expect(waiting()).toEqual([600, 1_200, 1_800, 2_400, 3_000]);
      await goBack();
    }
    expect(grownScreens()).toHaveLength(2);
    await tearDown();

    await openFromTheReview(aFiche(sixSections()));

    expect(ARRIVING.map(arrivalOf)).toEqual([null, null, null]);
  });

  test.each(['opened=autre', 'opened=', 'opened=zoom&opened=zoom', 'from=autre'])(
    'a parameter it does not know opens an ordinary fiche: %s',
    async (parameter) => {
      mockPulled = 50;
      const item = aFiche(genericExample(), { cover: aCover('C1') });

      await renderApp({
        ...accepted,
        content: { items: [item] },
        initialUrl: `/item/${item.id}?${parameter}`,
      });

      expect(screen.getByRole('header', { name: TITLE })).toBeVisible();
      expect(ARRIVING.map(arrivalOf)).toEqual([0, 0, 60]);
      expect(styleOf(screen.getByTestId('cover-frame', hidden))).toHaveProperty('transform');
      expect(screen.queryByTestId('fiche-review-bar')).toBeNull();
    },
  );
});

describe('The sections of a fiche enter when the scroll reaches them', () => {
  test('only those wholly below the fold wait', async () => {
    await openFiche([aFiche(sixSections(), { user_note: 'Vu chez Paul.' })], accepted);
    await layOutSix();
    // The note is at the top of what folds with it: iOS tells the place of that one in the content.
    await layOutSections({ note: 0 });
    let fold = screen.getByTestId('fiche-anchor-note').parent!;
    while (fold.props.testID !== 'fold-part') {
      fold = fold.parent!;
    }
    await fireEvent(fold, 'layout', {
      nativeEvent: { layout: { x: 0, y: 4_200, width: 362, height: 100 } },
    });

    // 675 points show: the template starts at 200, its second section at 800. The parts are counted from
    // the top of the content: what is under the template is not in it.
    expect(mockAreas.at(-1)).toEqual({ top: 0, height: 675, under: 83 });
    // The last one is the note, at the top of its fold: it waits for that one's place, 4,200 points down.
    expect(waiting()).toEqual([600, 1_200, 1_800, 2_400, 3_000, 0]);
  });

  test('the steps of a recipe wait as any section', async () => {
    await openFiche([aFiche(recipeExample())], accepted);
    await layOutFiche({ templateBottom: 4_000, templateTop: 200, ...IPHONE });
    await layOutSections({ ingredients: 300, steps: 1_400 });

    expect(waiting()).toEqual([1_400]);
  });

  test('what the bar of the review covers is not shown', async () => {
    await setFontScale(1);
    await openFromTheReview(aFiche(sixSections()));
    await layOutSix();

    await fireEvent(screen.getByTestId('fiche-review-bar'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 700, width: 402, height: 90 } },
    });

    expect(mockAreas.at(-1)).toEqual({ top: 0, height: 675 - 90, under: 83 + 90 });
  });

  test('the fiche may be laid out before the screen that shows it', async () => {
    await openFiche([aFiche(sixSections())], accepted);
    await layOutSix();

    await fireEvent(screen.getByTestId('fiche-scroll'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 402, height: 800 } },
    });

    expect(mockAreas.at(-1)).toEqual({ top: 0, height: 800 - 116 - 83, under: 83 });
  });

  test('once the user scrolls, nothing more is hidden', async () => {
    await openFiche([aFiche(sixSections())], accepted);
    told();

    await scrollFiche(100);

    expect(told()).toEqual(['taken by a finger', 'touch']);
  });

  test('A scroll that only JavaScript is told of leaves nothing hidden behind it', async () => {
    await openFiche([aFiche(sixSections())], accepted);
    await layOutSix();
    const fiche = screen.getByTestId('fiche-scroll');
    const at = (distance: number) => ({
      nativeEvent: {
        contentOffset: { x: 0, y: distance - IPHONE.headerHeight },
        contentSize: { width: 402, height: 5_000 },
        layoutMeasurement: { width: 402, height: IPHONE.height },
      },
    });
    await fireEvent(fiche, 'scrollBeginDrag', at(0));
    told();

    // Nothing at each frame, then where the finger lets go, then where the momentum ends.
    for (const distance of [250, 500, 700]) {
      await fireEvent(fiche, 'scroll', at(distance));
    }
    expect(told()).toEqual([]);
    await fireEvent(fiche, 'scrollEndDrag', at(700));
    expect(told()).toEqual(['stopped at 700']);
    await fireEvent(fiche, 'scroll', at(1_500));
    await fireEvent(fiche, 'momentumScrollEnd', at(1_800));
    expect(told()).toEqual(['stopped at 1800']);
  });

  test('a scroll made by the fiche first puts every section at its place', async () => {
    const { scrollTo } = (ScrollView as unknown as { prototype: { scrollTo: jest.Mock } })
      .prototype;
    const scrolls = () => {
      const [scrolledAt] = scrollTo.mock.invocationCallOrder;
      expect(scrollCommands()).toHaveLength(1);
      expect(told()).toEqual(['settle']);
      expect(mockSettled.mock.invocationCallOrder.at(-1)).toBeLessThan(scrolledAt!);
      expect(waiting()).toEqual([]);
    };
    const item = aFiche(sixSections(), inProgress(0.4));
    await openFiche([item], accepted);
    await layOutSix();
    scrollCommands();
    told();

    await press(screen.getByRole('button', { name: 'Reprendre à 40 %' }));
    scrolls();

    const choose = async (key: string) => {
      await press(screen.getByRole('button', { name: /^Sommaire, / }));
      await act(async () => announceChoice({ itemId: item.id, on: item.analyzed_at!, key }));
      await press(screen.getByRole('button', { name: 'OK' }));
      await settle();
    };
    await choose('section:4');
    scrolls();
    await choose('back');
    scrolls();
  });

  test('a section waiting for the scroll is there when the « Sommaire » goes to it', async () => {
    const item = aFiche(sixSections());
    await openFiche([item], accepted);
    await layOutSix();
    expect(waiting()).toHaveLength(5);

    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    const sheet = within(screen.getByTestId('contents-scroll'));
    await press(sheet.getByRole('button', { name: /^Mesures/ }));
    await settle();

    expect(waiting()).toEqual([]);
    expect([...mockParts.keys()].map(({ entered }) => entered.get())).toEqual(SIX.map(() => 1));
  });

  test('A fiche that comes while the item is open is simply there: another analysis', async () => {
    const item = aFiche(sixSections());
    const app = await openFiche([item], accepted);
    await layOutSix();
    expect(waiting()).toHaveLength(5);
    mockParts.clear();

    const again = { ...item, analyzed_at: '2026-12-01T03:00:00Z' };
    await app.syncs({ items: [{ ...again, fiche: { ...sixSections(), summary: 'Autre.' } }] });
    await layOutSix();

    expect(screen.getByText('Autre.')).toBeVisible();
    expect(waiting()).toEqual([]);
  });

  test('A fiche that comes while the item is open is simply there: its first one', async () => {
    const item = anItem({ title: TITLE, status: 'extracted' });
    const app = await openFiche([item], accepted);

    await app.syncs({ items: [aFiche(sixSections(), { id: item.id })] });
    await layOutSix();

    expect(arrivalOf('fiche-lead')).toBeNull();
    expect(mockParts.size).toBeGreaterThan(0);
    expect(waiting()).toEqual([]);
  });
});
