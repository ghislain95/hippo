// What opens by growing from its place in the two tabs, and what opens by a push (card-opening,
// cards-that-open design D1, D4, D7), on the app's real routes. The zoom is iOS's: what is proven here is
// which screen is asked to grow, from what, and from where iOS lets it close. The gestures of a card, its
// return and the page under it are in `features/today/opening.test.tsx`. Every title is fictitious.
import { screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import { aCategory, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { itemCard, showReview } from '@/features/review/__fixtures__/review';
import { cardOf, unanswered } from '@/features/today/__fixtures__/reading';
import { resetReducedMotion } from '@/testing/motion';
import {
  chooseInMenu,
  closesInto,
  endOpening,
  endReturn,
  followLink,
  goBack,
  grownScreens,
  inLibraryList,
  inTab,
  inTop,
  listedTitles,
  press,
  pressTab,
  pullLibrary,
  renderApp,
  settle,
  shownTab,
  startReturn,
  topTitle,
  within,
  type App,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

// jest takes the files of expo-router that are not for iOS, where a screen never grows: those that say
// from where it closes are the real ones here, up to the native view, whose props are kept.
jest.mock('expo-router/build/link/zoom/usePreventZoomTransitionDismissal', () =>
  jest.requireActual<object>('expo-router/build/link/zoom/usePreventZoomTransitionDismissal.ios'),
);
jest.mock('expo-router/build/link/zoom/zoom-transition-context-providers', () =>
  jest.requireActual<object>('expo-router/build/link/zoom/zoom-transition-context-providers.ios'),
);
jest.mock('expo-router/build/link/zoom/ZoomTransitionEnabler', () =>
  jest.requireActual<object>('expo-router/build/link/zoom/ZoomTransitionEnabler.ios'),
);
jest.mock('expo-router/build/link/preview/native', () => {
  const { createElement: h } = jest.requireActual<typeof import('react')>('react');
  return {
    ...jest.requireActual<object>('expo-router/build/link/preview/native'),
    LinkZoomTransitionEnabler: (asked: object) => h('GrownScreen', asked),
  };
});

type Host = ReturnType<typeof cardOf>;

const captured = (title: string, day: string, overrides: Partial<Item> = {}): Item =>
  anAnalysedItem(genericExample(), {
    title,
    created_at: `2026-${day}T09:00:00Z`,
    category_id: 3,
    ...overrides,
  });
const STARTED = captured('Les marées', '12-15', {
  read_status: 'in_progress',
  read_progress: 0.2,
  read_progress_at: '2026-12-15T20:00:00Z',
});
/** The five of « À lire », then the one it leaves out: « Remonté à la surface ». */
const TO_READ = [14, 13, 12, 11, 10].map((day, i) => captured(`Élément ${i + 1}`, `12-${day}`));
const FORGOTTEN = captured('Les nuages', '09-01');
const CUISINE = aCategory(3, 'Cuisine');
const MAISON = aCategory(5, 'Maison');
const TECH = aCategory(9, 'Tech');
const DEV = aCategory(1, 'Dev', { parent_id: 9 });

const show = () =>
  renderApp({
    now: '2026-12-16T09:00:00+01:00',
    content: {
      items: [STARTED, ...TO_READ, FORGOTTEN],
      categories: [CUISINE, MAISON, TECH, DEV],
    },
    ...unanswered,
  });

const pathOf = ({ id }: Item) => `/item/${id}`;
const today = () => inTab('today');
const resumeCard = () => today().getByRole('button', { name: /^Reprendre la lecture, / });
/** A tile, a row or an access of the shelves, or a row of the list shown. */
const inLibrary = (name: string) =>
  inLibraryList().getByRole('button', { name: new RegExp(`^${name}, `) });
const diveCard = (title: string) =>
  within(inTop('library').getByTestId('dive-list')).getByRole('button', {
    name: new RegExp(`^${title}, `),
  });

/** From where on each screen that grew, now open, iOS lets a finger close it: null, from anywhere. */
const closeFrom = () =>
  screen.root
    ?.queryAll((node) => node.type === 'GrownScreen')
    .map(({ props }) => props.dismissalBoundsRect as unknown);

async function close(): Promise<void> {
  await startReturn();
  await endReturn();
  await settle();
}

beforeEach(async () => {
  resetReducedMotion();
  // The roots are tiles at the standard text sizes only.
  await setPhone(402);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('A card opens by growing from its place', () => {
  test('Each card opens its screen by growing from itself', async () => {
    const app = await show();
    const expectGrown = async (card: Host, path: string) => {
      const [tab, before] = [shownTab(), grownScreens()];
      const label = String(card.props.accessibilityLabel);
      await press(card);
      expect([shownTab(), app.pathname()]).toEqual([tab, path]);
      expect(grownScreens()).toEqual([...before, path]);
      expect(closesInto()).toBe(label);
      await settle();
      await endOpening();
      await close();
    };

    await expectGrown(resumeCard(), pathOf(STARTED));
    await expectGrown(today().getByTestId('forgotten-card'), pathOf(FORGOTTEN));
    await expectGrown(cardOf('Élément 1'), pathOf(TO_READ[0]!));
    await expectGrown(cardOf('Élément 2'), pathOf(TO_READ[1]!));

    await pressTab('library');
    await expectGrown(inLibrary('Cuisine'), '/list');
    await press(inLibrary('Plonger dans ta mémoire'));
    await expectGrown(diveCard('Élément 5'), pathOf(TO_READ[4]!));
    expect(app.pathname()).toBe('/dive');
  });

  test('a card of the review too', async () => {
    const item = captured('Les marées', '12-05');
    await showReview(aReview({ items: [item] }), { content: { items: [item] } });

    await press(itemCard()!);

    expect(grownScreens()).toEqual([pathOf(item)]);
  });

  test('the tile opens the page of its category, and with reduced motion by a push', async () => {
    for (const reduced of [false, true]) {
      jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
      const app = await show();
      await pressTab('library');

      await press(inLibrary('Cuisine'));
      await settle();

      expect(app.pathname()).toBe('/list');
      expect(topTitle('library')).toBe('Cuisine');
      expect(listedTitles()).toHaveLength(7);
      expect(grownScreens()).toEqual(reduced ? [] : ['/list']);
      await tearDown();
    }
  });

  test('What is not a card opens by a push', async () => {
    const app = await show();
    const expectOpened = async (path: string) => {
      expect(app.pathname()).toBe(path);
      await settle();
      await goBack();
    };

    await chooseInMenu('Élément 1', 'Ouvrir');
    await expectOpened(pathOf(TO_READ[0]!));

    await pressTab('library');
    // An access, then a row of its list.
    await press(inLibrary('Tous les éléments'));
    await settle();
    await press(inLibrary('Élément 2'));
    await expectOpened(pathOf(TO_READ[1]!));
    await expectOpened('/list');

    await press(inLibrary('Tech'));
    expect(app.pathname()).toBe('/library');
    expect(inLibrary('Tech').props.accessibilityState).toEqual({ expanded: true });
    await press(inLibrary('Tout Tech'));
    expect(topTitle('library')).toBe('Tech');
    await expectOpened('/list');

    expect(grownScreens()).toEqual([]);
  });

  test('Two touches open one screen', async () => {
    const app = await show();
    const card = cardOf('Élément 1');
    await press(card);
    await press(card);
    expect(app.pathname()).toBe(pathOf(TO_READ[0]!));
    await goBack();
    await settle();
    expect(app.pathname()).toBe('/');

    await pressTab('library');
    const tile = inLibrary('Cuisine');
    await press(tile);
    await press(tile);
    expect(app.pathname()).toBe('/list');
    await goBack();
    await settle();

    expect(app.pathname()).toBe('/library');
    expect(grownScreens()).toEqual([pathOf(TO_READ[0]!), '/list']);
    // The second touch left no category for the next list, which a link opens on nothing.
    await followLink('/list');
    expect(topTitle('library')).toBe('Tous les éléments');
  });
});

describe('A touch right after a return is not lost', () => {
  test('a tile touched at the end of a return opens its page', async () => {
    const app: App = await show();
    await pressTab('library');
    const maison = inLibrary('Maison');
    await press(inLibrary('Cuisine'));
    await settle();
    await endOpening();
    await startReturn();

    await press(maison);
    // The page that leaves stays what it was.
    expect(topTitle('library')).toBe('Cuisine');
    await endReturn();
    await settle();

    expect(app.pathname()).toBe('/list');
    expect(topTitle('library')).toBe('Maison');
    expect(listedTitles()).toEqual([]);
    await goBack();
    expect(app.pathname()).toBe('/library');
  });
});

describe('Pulling the list syncs', () => {
  test('A page opened from its tile is pulled to sync', async () => {
    const app = await show();
    await pressTab('library');
    await press(inLibrary('Cuisine'));
    await settle();
    const sent = app.server.requests.length;
    app.server.answer(answers.never());

    await pullLibrary();

    expect(app.server.requests).toHaveLength(sent + 1);
    // A pull from anywhere else is the list's.
    expect(closeFrom()).toEqual([{ maxX: 32 }]);

    // A fiche has no such pull: it closes from anywhere.
    await pressTab('today');
    await press(cardOf('Élément 1'));
    await settle();
    expect(closeFrom()).toEqual([null, { maxX: 32 }]);
    // While its title is lifted, a finger that goes down over it closes nothing.
    const lifts = (name: string) =>
      press(inTop('today').getByRole('button', { name, includeHiddenElements: true }));
    await press(within(inTop('today').getByTestId('fiche-header')).getByText('Élément 1'));
    expect(closeFrom()).toEqual([{ maxX: 32 }, { maxX: 32 }]);
    await lifts('Fermer');
    await settle();
    expect(closeFrom()).toEqual([null, { maxX: 32 }]);
  });
});
