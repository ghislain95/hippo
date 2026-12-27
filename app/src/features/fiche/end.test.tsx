// The end of a fiche (living-fiche design D7, D8; RG-75, RG-149): the check its ring draws, and the mascot
// that looks over the bar, once. On the app's real routes; how the mascot moves is proven on the brick:
// `ui/art/MascotPeek.test.tsx`.
import { fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCover, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { copyWithBlock, itemCard, showReview } from '@/features/review/__fixtures__/review';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  chooseFromMenu,
  ficheMenu,
  ficheProgress,
  goBack,
  inLibraryList,
  layOutFiche,
  layOutSections,
  press,
  scrollCommands,
  scrollFiche,
  settle,
  styleOf,
  topTitle,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

const hidden = { includeHiddenElements: true };
const TITLE = 'Conférence Go';
/** 800 points show between the native bar and the home indicator. */
const IPHONE = { height: 800 + 116 + 34, headerHeight: 116, tabBarHeight: 34 };
const FIVE = ['Contexte', 'Installation', 'Réglages', 'Pièges', 'Suite'];

const aFiche = (headings: readonly string[], overrides: Partial<Item> = {}) =>
  anAnalysedItem(
    {
      ...genericExample(),
      sections: headings.map((heading) => ({ heading, body: `Le texte de ${heading}.` })),
      key_points: [],
    },
    { title: TITLE, read_status: 'to_read', read_progress: 0, ...overrides },
  );
const inProgress = {
  read_status: 'in_progress',
  read_progress: 0.4,
  read_progress_at: '2026-12-01T08:00:00Z',
} as const;
const read = {
  read_status: 'read',
  read_progress: 1,
  read_at: '2026-11-25T08:00:00Z',
} as const;

const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

/** The template from 200 points down, its sections 600 points apart: where its end is. */
async function layOut(headings: readonly string[] = FIVE): Promise<number> {
  const templateBottom = 200 + headings.length * 600;
  await layOutFiche({ templateTop: 200, templateBottom, titleBottom: 120, ...IPHONE });
  await layOutSections(
    Object.fromEntries(headings.map((_, index) => [`section:${index}`, index * 600])),
    { contentHeight: templateBottom + 1_000 },
  );
  return templateBottom;
}
/** Tells the height of what floats at the bottom, as iOS does. */
const layOutBar = (testID: string, height: number) =>
  fireEvent(screen.getByTestId(testID), 'layout', {
    nativeEvent: { layout: { x: 16, y: 700, width: 370, height } },
  });

/** Scrolls this far from the top, as a finger does. */
const scrollTo = (distance: number) => scrollFiche(distance - IPHONE.headerHeight, IPHONE);
/** Further than the end of the template, whatever floats over the bottom. */
const PAST = 900;

const mascot = () => screen.queryByTestId('mascot-peek', hidden);
const ring = () =>
  within(screen.getByTestId('fiche-reading-bar')).getByTestId('progress-ring', hidden);
/** How much of the check is hidden: '0%' once drawn. */
const checkLeft = () => {
  const { transform } = styleOf(within(ring()).getByTestId('unrolled', hidden));
  return (transform as [{ translateX: string }])[0].translateX;
};

beforeEach(async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

describe('The end of a fiche is told by its ring and by the mascot', () => {
  test('The mascot looks over the bar once', async () => {
    // What is recorded stays in the queue: the server of the tests does not hold it.
    await openFiche([aFiche(FIVE)], {
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    const end = await layOut();
    await layOutBar('fiche-reading-bar', 52);
    await scrollTo(1_000);
    expect(mascot()).toBeNull();

    await scrollTo(end - 700);
    // Its foot on the upper edge of the bar.
    expect(styleOf(mascot()!).bottom).toBe(52 + IPHONE.tabBarHeight);

    await settle(3_000);
    expect(mascot()).toBeNull();
    await scrollTo(1_000);
    await scrollTo(end - 700);
    expect(mascot()).toBeNull();

    await goBack();
    await settle();
    await press(inLibraryList().getByTestId('item-row'));
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
  });

  test('The mascot comes at the end of a fiche resumed', async () => {
    await openFiche([aFiche(FIVE, inProgress)], accepted);
    const end = await layOut();
    scrollCommands();
    await press(screen.getByRole('button', { name: 'Reprendre à 40 %' }));
    const [{ y }] = scrollCommands() as [{ y: number }];
    await scrollFiche(y, { ...IPHONE, drag: false });
    expect(mascot()).toBeNull();

    await scrollTo(end);
    expect(mascot()).not.toBeNull();
  });

  test('The mascot does not come for a fiche already finished', async () => {
    await openFiche([aFiche(FIVE, read)], accepted);
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
    await tearDown();

    // Its end shows without scrolling.
    await openFiche([aFiche(FIVE.slice(0, 1))], accepted);
    await layOutFiche({ templateTop: 200, templateBottom: 500, ...IPHONE });
    await scrollTo(300);
    expect(mascot()).toBeNull();
    await tearDown();

    await openFiche([aFiche(FIVE)], accepted);
    await layOut();
    await press(screen.getByRole('button', { name: /^Sommaire, / }));
    scrollCommands();
    const sheet = within(screen.getByTestId('contents-scroll'));
    await press(sheet.getByRole('button', { name: /^Suite/ }));
    const [{ y }] = scrollCommands() as [{ y: number }];
    // As far as the end.
    await scrollFiche(y + 300, { ...IPHONE, drag: false });
    expect(mascot()).toBeNull();
    await tearDown();

    // « Ne plus reprendre » makes it « Lu », and is no end either.
    await openFiche([aFiche(FIVE, inProgress)], accepted);
    await layOut();
    await chooseFromMenu('Ne plus reprendre');
    await settle();
    expect(ficheMenu().getByRole('button', { name: 'Marquer comme non lu' })).toBeVisible();
    expect(mascot()).toBeNull();
  });

  test('no mascot for an end that is not recorded: it would come again', async () => {
    const item = aFiche(FIVE);
    const app = await openFiche([
      { ...item, fiche: undefined, status: 'extracted', analyzed_at: null },
    ]);
    await app.syncs({ items: [item] });
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
    await tearDown();

    await openFiche([aFiche(FIVE)], accepted);
    const end = await layOut();
    await chooseFromMenu('Marquer comme non lu');
    await settle();
    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
  });

  test('The mascot comes without a bar, and in the review', async () => {
    await openFiche([aFiche(FIVE.slice(0, 1))], accepted);
    await layOutFiche({ templateTop: 200, templateBottom: 1_600, ...IPHONE });
    expect(screen.queryByTestId('fiche-reading-bar')).toBeNull();
    await scrollTo(PAST);
    expect(styleOf(mascot()!).bottom).toBe(0);
    await tearDown();

    const item = aFiche(FIVE);
    await showReview(aReview({ items: [item] }), { content: copyWithBlock({ items: [item] }) });
    await press(itemCard()!);
    await settle();
    const end = await layOut();
    await layOutBar('fiche-review-bar', 90);
    await scrollTo(end);
    expect(styleOf(mascot()!).bottom).toBe(90 + IPHONE.tabBarHeight);
  });

  test('Neither reduced motion nor the largest texts show the mascot', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openFiche([aFiche(FIVE)], accepted);
    await scrollTo(await layOut());
    expect(checkLeft()).toBe('0%');
    expect(styleOf(within(ring()).getByTestId('unrolled', hidden))).not.toHaveProperty(
      'transitionDuration',
    );
    expect(mascot()).toBeNull();
    await tearDown();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
    await openFiche([aFiche(FIVE)], accepted);
    await setFontScale(1.786);
    await scrollTo(await layOut());
    expect(ficheProgress()).toBe(100);
    expect(mascot()).toBeNull();
  });

  test('The ring draws a check as it closes', async () => {
    await openFiche([aFiche(FIVE)], accepted);
    const end = await layOut();
    expect(checkLeft()).toBe('-100%');
    await scrollTo(end - 1_000);
    expect(checkLeft()).toBe('-100%');

    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(checkLeft()).toBe('0%');
    expect(styleOf(within(ring()).getByTestId('unrolled', hidden))).toMatchObject({
      transitionProperty: 'transform',
      transitionDuration: 360,
    });

    await scrollTo(end - 1_000);
    expect(ficheProgress()).toBeLessThan(100);
    expect(checkLeft()).toBe('-100%');
  });

  test('VoiceOver meets neither the check nor the mascot', async () => {
    await openFiche([aFiche(FIVE)], accepted);
    await scrollTo(await layOut());

    expect(mascot()).not.toBeNull();
    expect(screen.queryByTestId('mascot-peek')).toBeNull();
    expect(mascot()!.props.pointerEvents).toBe('none');
    expect(within(ring()).queryByTestId('unrolled')).toBeNull();
    // What says it.
    expect(screen.getByRole('button', { name: /^Sommaire, 5 sections, lu à 100 %/ })).toBeVisible();
  });

  // An analysis keeps the status (RG-62): the end of a fiche not yet « Lu » is still to come.
  test.each([
    ['comes', 'one not finished', inProgress, 1],
    ['does not come', 'one already read', read, 0],
  ])('the mascot %s when another analysis replaces %s', async (_, __, status, times) => {
    const item = aFiche(FIVE, status);
    const app = await openFiche([item], accepted);
    await layOut();
    await scrollTo(1_000);
    await app.syncs({ items: [{ ...item, analyzed_at: '2026-12-01T03:00:00Z' }] });
    const end = await layOut();
    await scrollTo(1_000);
    expect(mascot()).toBeNull();
    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(screen.queryAllByTestId('mascot-peek', hidden)).toHaveLength(times);
  });
});

describe('What moves in a fiche', () => {
  test('Nothing that lived has left the fiche', async () => {
    await openFiche([aFiche(FIVE, { cover: aCover('C1') })], accepted);
    const end = await layOut();

    // The first screen arrives in turn.
    for (const testID of ['fiche-header', 'fiche-origin', 'fiche-lead']) {
      expect(styleOf(screen.getByTestId(testID)).animationName).toBeDefined();
    }
    // The cover stretches, leaves slower, and darkens.
    expect(styleOf(screen.getByTestId('cover-frame', hidden))).toHaveProperty('transform');
    expect(styleOf(screen.getByTestId('cover-picture', hidden))).toHaveProperty('transform');
    expect(styleOf(screen.getByTestId('cover-shade', hidden))).toHaveProperty('opacity');
    // Each section enters, its title behind a line, a stroke under it, its text pale.
    const parts = screen.getAllByTestId(/^fiche-anchor-section:/);
    expect(parts).toHaveLength(FIVE.length);
    for (const part of parts) {
      expect(styleOf(part)).toHaveProperty('opacity');
      expect(within(part).getByTestId('ink-stroke', hidden)).toBeTruthy();
      expect(within(part).getAllByTestId('inked')).toHaveLength(1);
    }
    // The bar rises, its ring turns and closes, the title slides into the native bar.
    expect(styleOf(screen.getByTestId('fiche-reading-bar')).animationName).toBeDefined();
    expect(topTitle('library')).not.toBe(TITLE);
    await scrollTo(end);
    expect(ficheProgress()).toBe(100);
    expect(checkLeft()).toBe('0%');
    expect(topTitle('library')).toBe(TITLE);
    expect(mascot()).not.toBeNull();
  });
});
