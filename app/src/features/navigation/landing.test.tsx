// The cards that settle once their screen is back in them (card-opening, cards-that-open design D5), on the
// app's real routes and the real engine of Reanimated: « Reprendre la lecture », « Plonger », the tiles. When
// a card does and does not, whatever the card: `ui/motion/Landing.test.tsx`. Every title is fictitious.
import { AccessibilityInfo, StyleSheet, type ViewProps } from 'react-native';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';
import { moveTo, resetTransition, runBack, slideBack } from '@/testing/transition';
import '@/ui/motion/Landing';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { router } from 'expo-router';
import { act, screen } from 'expo-router/testing-library';
import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import { ON_DIVE } from '@/features/library/dive/light';
import { aCategory, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { itemCard, showReview } from '@/features/review/__fixtures__/review';
import { cardOf, unanswered } from '@/features/today/__fixtures__/reading';
import {
  callOffReturn,
  closesInto,
  endOpening,
  endReturn,
  grownScreens,
  inTab,
  layOutFiche,
  openList,
  press,
  pressTab,
  renderApp,
  scrollFiche,
  settle,
  startReturn,
  topTitle,
  type App,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { movements } from '@/ui/motion/movements';
import tokens from '@/ui/theme/tokens.json';

jest.unmock('react-native-reanimated');

jest.mock('@/ui/motion/useTransitionValues', () => ({
  useTransitionValues: () =>
    jest.requireActual<typeof import('@/testing/transition')>('@/testing/transition').transition,
}));

const hidden = { includeHiddenElements: true };
type Host = ReturnType<typeof cardOf>;

const captured = (title: string, day: string, overrides: Partial<Item> = {}): Item =>
  anAnalysedItem(genericExample(), {
    title,
    created_at: `2026-${day}T09:00:00Z`,
    category_id: 3,
    ...overrides,
  });
const started = (title: string, day: number): Item =>
  captured(title, '12-01', {
    read_status: 'in_progress',
    read_progress: 0.2,
    read_progress_at: `2026-12-${day}T20:00:00Z`,
  });
const ITEMS = [
  started('Les marées', 15),
  started('Les phares', 14),
  ...[14, 13, 12, 11, 10].map((day, i) => captured(`Élément ${i + 1}`, `12-${day}`)),
  captured('Les nuages', '09-01'),
];

const show = () =>
  renderApp({
    now: '2026-12-16T09:00:00+01:00',
    content: { items: ITEMS, categories: [aCategory(3, 'Cuisine'), aCategory(5, 'Maison')] },
    ...unanswered,
  });

/** A card, under its screen too: the page is then hidden from VoiceOver, and so from the queries. */
const inPage = (tab: 'today' | 'library', name: RegExp) =>
  inTab(tab).getByRole('button', { name, ...hidden });
const resumeCard = () => inPage('today', /^Reprendre la lecture, /);
const tile = (name: string) => inPage('library', new RegExp(`^${name}, \\d+ élément`));

/** Touches a card, until its screen covers the page. */
async function open(card: Host): Promise<void> {
  await press(card);
  await settle();
  await endOpening();
}
/** Closes the screen shown by its button, up to its place: iOS has not told its end yet. */
async function closeInto(): Promise<void> {
  await startReturn();
  await runBack();
}
async function close(): Promise<void> {
  await closeInto();
  await settle(430);
  await endReturn();
}

/** iOS shows the page of the tab again: for it, the same movement as a return. */
async function showTodayAgain(): Promise<void> {
  let page: Host | null = inTab('today').getByTestId('today-screen');
  while (page !== null && page.type !== 'RNSScreen') {
    page = page.parent;
  }
  const { onWillAppear, onAppear } = page!.props;
  await act(async () => onWillAppear({ nativeEvent: {} }));
  await runBack();
  await act(async () => onAppear({ nativeEvent: {} }));
}

const rings = () => screen.queryAllByTestId('landing-ring', hidden);
/** The labels of the cards that settle now. */
const settling = () =>
  screen
    .getAllByTestId('landing-card', hidden)
    .filter((around) => givenAnimation(around) !== null)
    .flatMap((around) => around.queryAll((node) => node.props.role === 'button'))
    .map((card) => String(card.props.accessibilityLabel));
const expectNothing = () => expect([settling(), rings()]).toEqual([[], []]);

beforeEach(async () => {
  resetReducedMotion();
  resetTransition();
  // The roots are tiles at the standard text sizes only.
  await setPhone(402);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('A card settles when its screen is back in it', () => {
  test('A card settles once', async () => {
    const app = await show();
    const expectSettled = async (
      card: () => Host,
      path: string,
      ink = tokens.colors.light.text,
    ) => {
      expectNothing();
      await open(card());
      expect(app.pathname()).toBe(path);
      expectNothing();

      await closeInto();

      expect(settling()).toEqual([String(card().props.accessibilityLabel)]);
      expect(rings().map((ring) => StyleSheet.flatten(ring.props.style).borderColor)).toEqual([
        ink,
      ]);
      await settle(430);
      await endReturn();
      await settle(1_000);
      expectNothing();
    };

    await expectSettled(resumeCard, `/item/${ITEMS[0]!.id}`);
    await pressTab('library');
    await expectSettled(() => tile('Cuisine'), '/list');
    await press(inPage('library', /^Plonger dans ta mémoire, /));
    await settle();
    // Its outline is seen on the water.
    await expectSettled(() => inPage('library', /^Élément 1, /), `/item/${ITEMS[2]!.id}`, ON_DIVE);
  });

  test('A card settles when it lands, not when the finger lets go', async () => {
    await show();
    await pressTab('library');
    await open(tile('Cuisine'));
    await closeInto();
    expect(settling()).toHaveLength(1);
    await settle(430);
    await endReturn();
    await settle(1_000);

    await open(tile('Cuisine'));
    await startReturn();
    await slideBack();
    expectNothing();
    await settle(230);
    expectNothing();
    await settle(20);
    expect(settling()).toEqual(['Cuisine, 8 éléments']);

    await endReturn();
    await settle(movements.ring.duration);
    expectNothing();
  });

  // Under a fiche, no tab can be touched: they are hidden.
  test('it still does once another tab was shown, its page left open', async () => {
    const app = await show();
    await pressTab('library');
    await open(tile('Cuisine'));
    await pressTab('today');
    await settle(5_000);
    await pressTab('library');
    expect(app.pathname()).toBe('/list');
    expectNothing();

    await closeInto();

    expect(settling()).toEqual(['Cuisine, 8 éléments']);
  });

  test('A card that settles can be touched', async () => {
    const app = await show();
    await pressTab('library');
    await open(tile('Cuisine'));
    await closeInto();
    await endReturn();
    expect(settling()).toHaveLength(1);

    await press(tile('Cuisine'));

    expect(app.pathname()).toBe('/list');
    expect(topTitle('library')).toBe('Cuisine');
    expect(grownScreens()).toEqual(['/list', '/list']);
  });
});

describe('What did not come back settles nothing', () => {
  test('a fiche pulled half way and let go', async () => {
    const app = await show();
    await open(resumeCard());

    await startReturn();
    await moveTo(0, 0.2, 0.5, 0.3, 0);
    await callOffReturn();
    await settle(5_000);

    expect(app.pathname()).toBe(`/item/${ITEMS[0]!.id}`);
    expectNothing();
  });

  test('a fiche whose card has gone', async () => {
    await show();
    // Of « Remonté à la surface », then of « À lire ».
    for (const card of [
      () => inTab('today').getByTestId('forgotten-card'),
      () => cardOf('Élément 1'),
    ]) {
      await open(card());
      expect(closesInto()).toBeNull();
      await close();
      expectNothing();
    }

    // The item read to its end leaves « Reprendre la lecture » to another one, which got nothing back.
    const before = String(resumeCard().props.accessibilityLabel);
    await open(resumeCard());
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(2_200);
    await settle();
    expect(resumeCard().props.accessibilityLabel).not.toBe(before);
    await close();
    expectNothing();
  });

  test('a fiche opened from a card of the review', async () => {
    const item = captured('Les marées', '12-05');
    await showReview(aReview({ items: [item] }), { content: { items: [item] } });

    await open(itemCard()!);
    expect(grownScreens()).toEqual([`/item/${item.id}`]);
    // Its place kept, it has a card in « Reprendre la lecture », which got nothing back.
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(440);
    await settle();
    expect(resumeCard()).toBeTruthy();
    await close();

    expectNothing();
  });

  test('a fiche closed with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app: App = await show();

    await open(resumeCard());
    expect(app.pathname()).toBe(`/item/${ITEMS[0]!.id}`);
    await close();

    expectNothing();
  });

  test('a page that another list took the place of, from the other tab', async () => {
    await show();
    await pressTab('library');
    await open(tile('Cuisine'));
    await pressTab('today');
    await openList({ kind: 'toRead' });
    expect(topTitle('library')).toBe('À lire');

    await endOpening();
    await close();

    expect(topTitle('library')).toBe('Bibliothèque');
    expectNothing();
  });

  test('a fiche taken away while the other tab is shown, by the notification of the morning', async () => {
    const app = await show();
    await open(resumeCard());
    // From a link of the fiche.
    await openList({ kind: 'toRead' });
    expect(app.pathname()).toBe('/list');

    // What a touch on the notification does (`MorningNotifications`).
    await act(async () => router.dismissTo('/'));
    await settle(50);
    expect(app.pathname()).toBe('/');
    await showTodayAgain();

    expectNothing();
  });

  test('a tab left then shown again', async () => {
    await show();
    await open(resumeCard());
    await close();
    await settle(1_000);

    await pressTab('library');
    await pressTab('today');
    await showTodayAgain();

    expectNothing();
  });
});

test('VoiceOver is on the card again', async () => {
  await show();
  const label = String(resumeCard().props.accessibilityLabel);
  const read = () =>
    inTab('today')
      .getAllByRole('button')
      .map((one) => one.props.accessibilityLabel);
  const before = read();
  await open(resumeCard());
  const events = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  events.mockClear();

  await closeInto();
  expect(rings()).toHaveLength(1);
  expect(events).not.toHaveBeenCalled();
  await endReturn();
  await settle(50);

  // React Native's jest setup draws a view by a component: its instance holds its props.
  expect(
    events.mock.calls.map(([view, event]) => [
      event,
      (view as unknown as { props: ViewProps }).props.accessibilityLabel,
    ]),
  ).toEqual([['focus', label]]);
  // It reads the card as before, and the outline that still plays is not met.
  expect(rings()).toHaveLength(1);
  expect(read()).toEqual(before);
  expect(screen.queryByTestId('landing-ring')).toBeNull();
});
