// The list of an edition under its open cards (edition-screen, news-cards design D10): where it is brought
// as they stop, and what it unfolds. On the app's real routes and a real copy; jest lays nothing out, so
// that the places of the lines are given here. Every title is fictitious.
import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import { isValidElement, type ReactNode } from 'react';
import { AccessibilityInfo, ScrollView, Text, View } from 'react-native';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { resetReducedMotion } from '@/testing/motion';
import { dragCards, turnTo } from '@/testing/cards';
import {
  chooseInMenu,
  endOpening,
  endReturn,
  endTransition,
  followLink,
  goBack,
  grownScreens,
  press,
  setHeaderHeight,
  setSafeArea,
  settle,
  startReturn,
} from '@/testing/renderApp';

import {
  DAY,
  focused,
  hasDot,
  showEdition,
  stories,
  story,
  storyTitles,
  today,
  top,
} from './__fixtures__/edition';
import { shownTitle } from './__fixtures__/story';

const YESTERDAY = '2026-12-15';
const READ_AT = '2026-12-16T05:50:00Z';
const hidden = { includeHiddenElements: true };

/** The page is 800 points high, 100 of them under its bar and 40 over the home indicator. */
const [PAGE, BAR, HOME] = [800, 100, 40];
const MIDDLE = BAR + (PAGE - BAR - HOME) / 2;
/** A line every 100 points, from 500 points down the page; the end comes 200 after the last one. */
const [FIRST, LINE] = [500, 100];

/** Where the list is, as iOS counts it: from under the bar. */
let scrolled = -BAR;
/** What it was asked since the last call, always at once: not what a card is, for its own top. */
function brought(): number[] {
  const { scrollTo } = (
    ScrollView as unknown as {
      prototype: { scrollTo: jest.Mock<void, [{ y: number; animated: boolean }]> };
    }
  ).prototype;
  const pages = ['today-screen', 'past-edition-screen'];
  const contexts = scrollTo.mock.contexts as { props: { testID?: string } }[];
  const sent = scrollTo.mock.calls.flatMap(([asked], call) =>
    pages.includes(contexts[call]!.props.testID ?? '') ? [asked] : [],
  );
  scrollTo.mockClear();
  expect(sent.every(({ animated }) => !animated)).toBe(true);
  scrolled = sent.at(-1)?.y ?? scrolled;
  return sent.map(({ y }) => y);
}

async function openYesterday(): Promise<void> {
  await press(today().getByRole('button', { name: 'Matins précédents' }));
  await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
}
const linesDrawn = () =>
  today()
    .getAllByTestId('edition-story', hidden)
    .map((line) => String(line.props.accessibilityLabel));
const linesOf = (name: string) => linesDrawn().filter((label) => label.startsWith(name));
/** Where the line of this event is in the page, among those drawn now. */
const placeOf = (title: string) =>
  FIRST + LINE * linesDrawn().findIndex((label) => label.startsWith(`${title},`));
const endPlace = () => FIRST + LINE * linesDrawn().length + 200;
/** What puts this line in the middle of the screen. */
const inTheMiddle = (title: string) => placeOf(title) + LINE / 2 - MIDDLE;

/** The label of the line that a view holds. */
function labelIn(node: ReactNode): string | null {
  if (Array.isArray(node)) {
    return node.reduce<string | null>((found, one: ReactNode) => found ?? labelIn(one), null);
  }
  if (!isValidElement<{ accessibilityLabel?: string; children?: ReactNode }>(node)) {
    return null;
  }
  return node.props.accessibilityLabel ?? labelIn(node.props.children);
}

/** Says where the views of the page are, `below` points of it after the end of the edition. */
function placeViews(below = 1_000, places = { line: placeOf, end: endPlace }): void {
  const page = () => places.end() + below;
  type Drawn = { props: { testID?: string; children?: ReactNode } };
  const box = (y: number, height: number) => ({ x: 0, y, width: 400, height });
  const spyOn = (drawn: unknown, name: string) =>
    jest.spyOn((drawn as { prototype: Record<string, () => unknown> }).prototype, name);
  spyOn(View, 'getBoundingClientRect').mockImplementation(function (this: Drawn) {
    const label = this.props.testID === 'swipe-row' ? labelIn(this.props.children) : null;
    return label === null ? box(0, 0) : box(places.line(label.split(',')[0]!) - scrolled, LINE);
  } as () => unknown);
  spyOn(Text, 'getBoundingClientRect').mockImplementation(() => box(places.end() - scrolled, 30));
  spyOn(ScrollView, 'getBoundingClientRect').mockImplementation(() => box(0, PAGE));
  spyOn(ScrollView, 'getInnerViewRef').mockImplementation(() => ({
    getBoundingClientRect: () => box(-scrolled, page()),
  }));
}
async function layOut(below?: number): Promise<void> {
  await setSafeArea({ bottom: HOME, height: PAGE });
  await setHeaderHeight(BAR);
  placeViews(below);
  brought();
}

const openLine = async (title: string) => {
  await press(top().getByRole('button', { name: new RegExp(`^${title},`) }));
  await settle();
  await endOpening();
};

beforeEach(() => {
  resetReducedMotion();
  scrolled = -BAR;
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The list follows the card in front', () => {
  test.each(['in Aujourd’hui', 'in a previous morning'])(
    'The list is at the line of the event read last, %s',
    async (where) => {
      const edition = { general: stories(5), tech: stories(4, 'Outil') };
      if (where === 'in Aujourd’hui') {
        await showEdition(edition);
      } else {
        await showEdition([anEdition(DAY), anEdition(YESTERDAY, edition)]);
        await press(today().getByRole('button', { name: 'Matins précédents' }));
        await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
      }
      await layOut();
      await openLine('Actualité 1');
      expect(brought()).toEqual([]);

      for (const [card, title] of [
        [2, 'Actualité 2'],
        [3, 'Actualité 3'],
        [4, 'Actualité 4'],
        [5, 'Actualité 5'],
      ] as const) {
        await turnTo(card);
        expect(brought()).toEqual([inTheMiddle(title)]);
      }

      await goBack();
      await settle(2_000);
      expect(brought()).toEqual([]);
    },
  );

  test('The line touched is where it was left', async () => {
    await showEdition({ general: stories(9), tech: stories(4, 'Outil') });
    await layOut();
    scrolled = 480;
    // The seventh line, under « Voir les 3 autres ».
    expect(placeOf('Outil 1') - scrolled).toBe(620);
    await openLine('Outil 1');

    await turnTo(9);
    expect(linesDrawn()).toHaveLength(13);
    expect(brought()).toEqual([inTheMiddle('Actualité 9')]);
    await turnTo(10);

    expect(brought()).toHaveLength(1);
    expect(placeOf('Outil 1') - scrolled).toBe(620);
  });

  test('The list is at its end after the last card', async () => {
    await showEdition({ general: stories(3) });
    await layOut();
    await openLine('Actualité 3');

    await turnTo(4);

    expect(brought()).toEqual([endPlace() + 15 - MIDDLE]);
    await goBack();
    await settle(2_000);
    expect(brought()).toEqual([]);
  });

  test('it goes no further than the end of the page', async () => {
    await showEdition({ general: stories(3) });
    await layOut(50);
    await openLine('Actualité 1');

    await turnTo(4);

    expect(brought().at(-1)).toBe(endPlace() + 50 - (PAGE - HOME));
  });

  test('it is at the line of the event opened by « Ouvrir », once its card covers it', async () => {
    await showEdition({ general: stories(3) });
    await layOut();
    await chooseInMenu('Actualité 1,', 'Ouvrir');
    await settle();
    // The page still shows, beside the screen that comes.
    expect(brought()).toEqual([]);

    await endOpening();
    expect(brought()).toEqual([inTheMiddle('Actualité 1')]);
    await turnTo(2);
    expect(brought()).toEqual([inTheMiddle('Actualité 2')]);
    await turnTo(1);
    expect(brought()).toEqual([inTheMiddle('Actualité 1')]);
  });

  test('it is at the line of an event opened by the widget, that its section folded', async () => {
    await showEdition({ general: stories(9) });
    await layOut();

    await followLink(`/editions/${DAY}/8`);
    await settle();
    await endOpening();

    expect(linesDrawn()).toHaveLength(9);
    expect(brought()).toEqual([inTheMiddle('Actualité 8')]);
    await goBack();
    await endTransition();
    expect(brought()).toEqual([]);
  });

  test('the same when the app starts on it', async () => {
    // Brought as it is drawn, when nothing can be asked of the screen yet.
    placeViews(1_000, { line: (title) => FIRST + LINE * Number(title.at(-1)), end: () => 1_500 });
    await showEdition({ general: stories(9) }, { initialUrl: `/editions/${DAY}/8` });
    await settle();

    expect(linesDrawn()).toHaveLength(9);
    // The bars are not measured here: the middle is another one.
    expect(brought()).toHaveLength(1);
    expect(scrolled).toBeGreaterThan(FIRST + LINE * 3);
  });

  test('with reduced motion too, the line touched is where it was left', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showEdition({ general: stories(5) });
    await layOut();
    scrolled = 200;
    const before = placeOf('Actualité 3') - scrolled;
    await openLine('Actualité 3');
    expect(brought()).toEqual([]);

    await turnTo(2);
    expect(brought()).toEqual([inTheMiddle('Actualité 2')]);
    await turnTo(3);
    expect(brought()).toHaveLength(1);
    expect(placeOf('Actualité 3') - scrolled).toBe(before);
  });

  test('cards left on their way to another count as stopped there', async () => {
    await showEdition({ general: stories(5) });
    await layOut();
    await openLine('Actualité 1');
    await dragCards(1.7);
    await goBack();
    expect(brought()).toEqual([inTheMiddle('Actualité 2')]);
    await endTransition();
    expect(hasDot('Actualité 2')).toBe(false);

    // With a finger: before the list shows, not once it is there.
    await openLine('Actualité 3');
    await dragCards(3.7);
    await startReturn();
    expect(brought()).toEqual([inTheMiddle('Actualité 4')]);
    await endReturn();
    await settle(2_000);
    expect(brought()).toEqual([]);
  });

  test('a list opened again, after another tab took both away, is at its top', async () => {
    await showEdition([anEdition(DAY), anEdition(YESTERDAY, { general: stories(5) })]);
    await layOut();
    await openYesterday();
    await openLine('Actualité 1');
    await turnTo(3);
    await act(async () => router.dismissAll());
    await settle(50);
    brought();

    await openYesterday();
    await settle(2_000);
    expect(brought()).toEqual([]);
    await openLine('Actualité 1');
    // Each time the edition, from its dawn, then the card.
    expect(grownScreens()).toHaveLength(4);
  });

  test.each([
    [
      'its cards and it were taken away together',
      async () => {
        await openYesterday();
        await openLine('Hier 6');
        await turnTo(7);
        expect(linesOf('Hier')).toHaveLength(9);
        await act(async () => router.dismissAll());
      },
    ],
    [
      'its cards were closed without it, opened by the widget',
      async () => {
        await followLink(`/editions/${YESTERDAY}/8`);
        await settle();
        await endOpening();
        await goBack();
        await endTransition();
      },
    ],
  ])('a list opened after %s knows nothing of them', async (_what, readAndLeave) => {
    await showEdition([anEdition(DAY), anEdition(YESTERDAY, { general: stories(9, 'Hier') })]);
    await layOut();
    await readAndLeave();
    await settle(50);
    brought();

    await openYesterday();
    await settle(2_000);

    expect(linesOf('Hier')).toHaveLength(6);
    expect(brought()).toEqual([]);
  });

  test('A list folded meanwhile is not moved', async () => {
    const app = await showEdition({ general: stories(3) });
    await layOut();
    await openLine('Actualité 1');

    app.server.editions.kept = app.server.editions.kept.map((e) => ({ ...e, read_at: READ_AT }));
    await app.syncs({});
    expect(today().getByRole('button', { name: 'Édition du matin lue', ...hidden })).toBeTruthy();
    // To its top, once.
    expect(brought()).toEqual([-BAR]);

    await turnTo(2);
    expect(shownTitle()).toBe('Actualité 2');
    expect(brought()).toEqual([]);
  });
});

describe('A folded event read in its card is shown by the list', () => {
  test('A folded event read in its card is shown by the list', async () => {
    await showEdition({ general: stories(9) });
    await layOut();
    expect(storyTitles()).toHaveLength(6);
    await openLine('Actualité 6');
    expect(linesDrawn()).toHaveLength(6);
    focused();

    await turnTo(7);
    expect(brought()).toEqual([inTheMiddle('Actualité 7')]);
    // VoiceOver stays on the cards.
    expect(focused()).toEqual(['Actualité 7']);
    await goBack();
    await settle(2_000);

    expect(storyTitles()).toHaveLength(9);
    expect(today().queryByText(/^Voir les/)).toBeNull();
    expect(hasDot('Actualité 7')).toBe(false);
    expect(hasDot('Actualité 8')).toBe(true);
    expect(story('Actualité 7')).toBeVisible();
  });
});
