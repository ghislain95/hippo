// The cards of Aujourd'hui that open by growing from their place (card-opening, cards-that-open design D1
// to D3, D7), on the app's real routes, a real copy and a real queue. The zoom is iOS's: what is proven
// here is what it is asked, which screen grows from which card, what that card is when the screen closes,
// and what becomes of a touch made before iOS has told that it is closed. Every title is fictitious.
import { act } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import type { Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { resetReducedMotion } from '@/testing/motion';
import {
  callOffReturn,
  chooseInMenu,
  closesInto,
  coveredScreen,
  endOpening,
  endReturn,
  followLink,
  goBack,
  grownScreens,
  inTab,
  layOutFiche,
  press,
  pressTab,
  renderApp,
  screenText,
  scrollFiche,
  settle,
  startReturn,
  within,
  type App,
} from '@/testing/renderApp';

import {
  buttonUnder,
  cardOf,
  hidden,
  placeShown,
  queued,
  readingTitles,
  swipeCard,
  touch,
  unanswered,
} from './__fixtures__/reading';

const DAY_MS = 86_400_000;
const NOW = '2026-12-16T09:00:00+01:00';
const pathOf = (item: Item | undefined) => `/item/${item!.id}`;

const today = () => inTab('today');
/** Under a fiche, the page is hidden from VoiceOver, and so from the queries. */
const page = () => today().getByTestId('today-screen', hidden);
const resumeCard = () =>
  today().queryByRole('button', { name: /^Reprendre la lecture/, ...hidden });
const forgottenCard = () => today().getByTestId('forgotten-card', hidden);
const labelOf = (card: ReturnType<typeof forgottenCard> | null) =>
  String(card?.props.accessibilityLabel);

/** « Élément 1 », the newest, to « Élément n », each with a fiche never read. */
const toRead = (count: number): Item[] =>
  Array.from({ length: count }, (_, i) => captured(`Élément ${i + 1}`, i + 1));

const show = (held: Item[]): Promise<App> =>
  renderApp({ now: NOW, content: { items: held }, ...unanswered });

const started = (title: string, progress: number, day: number): Item =>
  anAnalysedItem(genericExample(), {
    title,
    read_status: 'in_progress',
    read_progress: progress,
    read_progress_at: `2026-12-${String(day).padStart(2, '0')}T20:00:00Z`,
  });
const captured = (title: string, days: number): Item =>
  anAnalysedItem(genericExample(), {
    title,
    created_at: new Date(Date.parse(NOW) - days * DAY_MS).toISOString(),
  });

/** Touches a card, until its fiche covers the page. */
async function open(card: ReturnType<typeof forgottenCard>): Promise<void> {
  await press(card);
  await settle();
  await endOpening();
}

/** Closes the fiche by its button, its edge or a pull: iOS moves it, then tells it. */
async function close(): Promise<void> {
  await startReturn();
  await endReturn();
  await settle();
}

/** Reads the fiche shown up to `progress`: kept at once from its top, or from 95 %, else when it is left. */
async function readTo(progress: number): Promise<void> {
  await layOutFiche({ templateBottom: 3_000 });
  await scrollFiche(progress * (3_000 - 800));
  await settle();
}

beforeEach(resetReducedMotion);

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('A card opens by growing from its place', () => {
  test('A card that grows keeps its gestures', async () => {
    const [item] = toRead(1);
    const app = await show([item!]);
    const isPinned = () => within(cardOf('Élément 1')).queryByLabelText('Épinglé', hidden) !== null;

    await swipeCard('left');
    expect(isPinned()).toBe(true);
    await touch(buttonUnder('Élément 1', 'Ne plus épingler'), 400);
    expect(isPinned()).toBe(false);
    await chooseInMenu('Élément 1', 'Épingler');
    await settle();
    expect(isPinned()).toBe(true);

    expect(app.pathname()).toBe('/');
    expect(grownScreens()).toEqual([]);

    await press(cardOf('Élément 1'));
    await press(cardOf('Élément 1'));
    expect(app.pathname()).toBe(pathOf(item));
    expect(grownScreens()).toEqual([pathOf(item)]);
  });

  test('With reduced motion a card opens by a push', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const [item] = toRead(1);
    const app = await show([item!]);

    await open(cardOf('Élément 1'));
    expect(app.pathname()).toBe(pathOf(item));
    await readTo(0.2);
    await close();

    // The same for the card it is on now.
    await open(resumeCard()!);
    expect(app.pathname()).toBe(pathOf(item));
    expect(grownScreens()).toEqual([]);
  });
});

describe('A screen goes back into its own card or into none', () => {
  test('The card of an item read further takes its fiche back', async () => {
    const item = started('Les marées', 0.2, 15);
    await show([item]);

    await open(resumeCard()!);
    expect(grownScreens()).toEqual([pathOf(item)]);
    await readTo(0.4);

    expect(closesInto()).toMatch(/^Reprendre la lecture, Les marées, /);
    await close();

    expect(labelOf(resumeCard())).toMatch(/^Reprendre la lecture, Les marées, .*laissé à 40 %$/);
    // It is still what the fiche grew from.
    expect(closesInto()).toBe(labelOf(resumeCard()));
  });

  test('Scrolled from its top again, a fiche still goes back into its card', async () => {
    const item = started('Les marées', 0.45, 15);
    const app = await show([item]);
    const card = resumeCard()!;
    await open(card);

    // Its first screen, read before going on.
    await readTo(0.003);
    await settle(10_000);
    expect(await queued(app)).toEqual([]);
    await readTo(0.3);
    expect(closesInto()).toMatch(/^Reprendre la lecture, Les marées, /);
    await close();

    expect(labelOf(resumeCard())).toMatch(/laissé à 30 %$/);
    expect(resumeCard()).toBe(card);
  });

  test('A fiche never goes back into the card of another item', async () => {
    const [last, before] = [started('Les marées', 0.2, 15), started('Les phares', 0.3, 14)];
    const olds = [captured('Les nuages', 40), captured('Les dunes', 50)];
    // The five of « À lire »: the old ones are not among them.
    await show([last, before, ...toRead(5), ...olds]);

    await open(resumeCard()!);
    await readTo(1);
    expect(labelOf(resumeCard())).toMatch(/^Reprendre la lecture, Les phares, /);
    expect(closesInto()).toBeNull();
    await close();

    const [forgotten] = labelOf(forgottenCard()).split(', ');
    await open(forgottenCard());
    expect(grownScreens()).toEqual([
      pathOf(last),
      pathOf(olds.find(({ title }) => title === forgotten)),
    ]);
    expect(closesInto()).toBeNull();
    await close();
    const other = olds.find(({ title }) => title !== forgotten);
    expect(labelOf(forgottenCard()).split(', ')[0]).toBe(other?.title);
  });

  describe("Aujourd'hui is up to date before the fiche closes", () => {
    /** The fiche closes to the middle, its card gone, over a page that no longer moves. */
    const expectStillPage = async (app: App) => {
      expect(closesInto()).toBeNull();
      const under = screenText(page());
      const cards = () => [resumeCard(), cardOf('Élément 2'), cardOf('Élément 3')];
      const before = cards();

      await close();

      expect(app.pathname()).toBe('/');
      expect(screenText(page())).toBe(under);
      // The very same cards, none drawn anew.
      cards().forEach((card, index) => expect(card).toBe(before[index]));
    };

    test('without a scroll, there is nothing to resume', async () => {
      const app = await show(toRead(3));

      await open(cardOf('Élément 1'));

      expect(readingTitles()).toEqual(['Élément 2', 'Élément 3']);
      expect(placeShown()).toBe('1 sur 2');
      expect(resumeCard()).toBeNull();
      await expectStillPage(app);
    });

    test('scrolled to 20 %, « Reprendre la lecture » is under it', async () => {
      const app = await show(toRead(3));

      await open(cardOf('Élément 1'));
      await readTo(0.2);

      expect(readingTitles()).toEqual(['Élément 2', 'Élément 3']);
      expect(labelOf(resumeCard())).toMatch(/^Reprendre la lecture, Élément 1, .*laissé à 20 %$/);
      await expectStillPage(app);
    });
  });

  describe('The page keeps still while a card grows', () => {
    /** Touches the first card, its item read in the copy before its fiche covers the page. */
    const touchFirst = async () => {
      const [first, ...others] = toRead(3);
      const app = await show([first!, ...others]);
      const before = screenText(page());
      await press(cardOf('Élément 1'));
      await settle(1_000);
      expect(app.pathname()).toBe(pathOf(first));
      expect(await queued(app)).toEqual([
        { itemId: first!.id, kind: 'reading', body: { read_progress: 0 } },
      ]);
      return before;
    };
    const expectStill = (before: string) => {
      expect(readingTitles()).toEqual(['Élément 1', 'Élément 2']);
      expect(placeShown()).toBe('1 sur 3');
      expect(resumeCard()).toBeNull();
      expect(screenText(page())).toBe(before);
    };
    const expectUpToDate = () => {
      expect(readingTitles()).toEqual(['Élément 2', 'Élément 3']);
      expect(placeShown()).toBe('1 sur 2');
      expect(resumeCard()).toBeNull();
    };

    test('it is up to date once the fiche covers it', async () => {
      expectStill(await touchFirst());

      await endOpening();

      expectUpToDate();
    });

    test('a return that iOS tells late does not let it move under the next card', async () => {
      const items = toRead(3);
      const app = await show(items);
      await open(cardOf('Élément 1'));
      const { below } = coveredScreen();
      await goBack();

      await press(cardOf('Élément 2'));
      await act(async () => below.props.onAppear({ nativeEvent: {} }));
      await settle(1_000);

      expect(app.pathname()).toBe(pathOf(items[1]));
      expect(readingTitles()).toEqual(['Élément 2', 'Élément 3']);
      await endOpening();
      expect(readingTitles()).toEqual(['Élément 3']);
    });

    test('it is up to date 1.5 s after the touch, even if iOS tells nothing', async () => {
      expectStill(await touchFirst());

      await settle(500);

      expectUpToDate();
    });
  });
});

describe('A touch right after a return is not lost', () => {
  /** « Élément 1 » is closing: its page is back under the finger, and iOS has not told it yet. */
  const comeBack = async () => {
    const items = toRead(4);
    const app = await show(items);
    await open(cardOf('Élément 1'));
    await startReturn();
    return { app, items };
  };
  /** Steps back from the fiche shown: Aujourd'hui is there, and stays. */
  const expectOneStepBack = async (app: App) => {
    await goBack();
    await settle(2_000);
    expect(app.pathname()).toBe('/');
  };

  test('A card touched at the end of a return opens', async () => {
    const { app, items } = await comeBack();

    await press(cardOf('Élément 2'));
    await touch(today().getByTestId('reading-next', hidden));
    await press(cardOf('Élément 3'));
    expect(app.pathname()).toBe(pathOf(items[0]));
    await endReturn();

    expect(app.pathname()).toBe(pathOf(items[2]));
    // By a push: only the press of a link grows.
    expect(grownScreens()).toEqual([pathOf(items[0])]);
    await expectOneStepBack(app);
  });

  test('the page keeps still under a card whose touch was kept', async () => {
    const { app, items } = await comeBack();
    const { top, below } = coveredScreen();
    await press(cardOf('Élément 2'));

    await act(async () => top.props.onDismissed({ nativeEvent: { dismissCount: 1 } }));
    await settle(50);
    expect(app.pathname()).toBe(pathOf(items[1]));
    // The end of the return, told late: the fiche opened since does not cover the page yet.
    await act(async () => below.props.onAppear({ nativeEvent: {} }));
    await settle(1_000);

    expect(await queued(app)).toHaveLength(2);
    expect([...readingTitles(), placeShown()]).toEqual(['Élément 2', 'Élément 3', '1 sur 3']);
    await endOpening();
    expect([...readingTitles(), placeShown()]).toEqual(['Élément 3', 'Élément 4', '1 sur 2']);
  });

  test('A return called off keeps no touch', async () => {
    const { app, items } = await comeBack();
    // By another finger, while the first one pulls.
    await press(cardOf('Élément 2'));

    await callOffReturn();
    expect(app.pathname()).toBe(pathOf(items[0]));
    await close();

    expect(app.pathname()).toBe('/');
    expect(grownScreens()).toEqual([pathOf(items[0])]);
  });

  test('A touch is forgotten after a while, whatever brings the page back', async () => {
    const { app, items } = await comeBack();
    await press(cardOf('Élément 2'));
    // A link shows something else first, over the fiche that was closing.
    await followLink(pathOf(items[2]));
    await settle(60_000);
    await goBack();
    expect(app.pathname()).toBe(pathOf(items[0]));

    await expectOneStepBack(app);
  });

  test('a return called off keeps no touch for a fiche that the app closes itself', async () => {
    const { app } = await comeBack();
    await press(cardOf('Élément 2'));
    await callOffReturn();
    await settle(5_000);

    await expectOneStepBack(app);
  });

  test('a touch is forgotten once another tab is shown', async () => {
    const { app } = await comeBack();
    const { top, below } = coveredScreen();
    await press(cardOf('Élément 2'));

    await followLink('/library');
    await act(async () => {
      top.props.onDismissed({ nativeEvent: { dismissCount: 1 } });
      below.props.onAppear({ nativeEvent: {} });
    });
    await settle();
    expect(app.pathname()).toBe('/library');
    await pressTab('today');
    await settle();

    expect(app.pathname()).toBe('/');
  });

  test('a card touched while another one opens is not kept for later', async () => {
    const { app, items } = await comeBack();
    await endReturn();

    await press(cardOf('Élément 2'));
    await touch(today().getByTestId('reading-next', hidden));
    await press(cardOf('Élément 3'));
    expect(app.pathname()).toBe(pathOf(items[1]));

    await expectOneStepBack(app);
    expect(grownScreens()).toEqual([pathOf(items[0]), pathOf(items[1])]);
  });
});
