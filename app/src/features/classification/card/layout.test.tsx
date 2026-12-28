// How the card of a category is laid out (category-card design D7): the keyboard, small windows, large
// texts and VoiceOver, on the app's real routes.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, ScrollView, View } from 'react-native';

import { setFontScale } from '@/features/library/__fixtures__/entries';
import { aCategory, type Category } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { resetReducedMotion } from '@/testing/motion';
import {
  allTexts,
  moveKeyboard,
  press,
  renderApp,
  scrollCommands,
  setHeaderHeight,
  setSafeArea,
  settle,
  styleOf,
  within,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  action,
  actionLabel,
  announcements,
  button,
  choose,
  field,
  openTab,
  place,
  pressAction,
  quoted,
  rows,
  self,
  tab,
  takenHere,
  type,
} from '../__fixtures__/categoryCard';
import { sent } from '../__fixtures__/shelves';

const SCREEN_KEYBOARD = 336;

const setWindow = (width: number, height: number, fontScale = 1) =>
  act(async () => Dimensions.set({ window: { width, height, fontScale, scale: 3 } }));

beforeEach(async () => {
  resetReducedMotion();
  await setWindow(402, 874);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const MAISON = aCategory(4, 'Maison');
const MENAGE = aCategory(5, 'Ménage', { parent_id: 4 });
const OUTILS = aCategory(6, 'Outils');

const openNew = (...categories: Category[]) =>
  renderApp({ content: { categories }, initialUrl: '/category/new' });
const list = () => screen.getByTestId('category-card');
/** The room left under the last row. */
const roomUnder = () => {
  const { paddingBottom } = list().props.contentContainerStyle as { paddingBottom: number };
  return paddingBottom - tokens.spacing.lg;
};

describe('The card is usable with the keyboard, large texts, VoiceOver and reduced motion', () => {
  test('Nothing of the card is hidden by the keyboard nor by the button', async () => {
    await openNew(...Array.from({ length: 30 }, (_, id) => aCategory(id + 1, `Rayon ${id + 1}`)));
    await setSafeArea({ bottom: 34, height: 874 });
    await act(async () => {
      screen.getByTestId('card-bar').props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 370, height: 60 } },
      });
    });
    const withButton = 60 + 34;
    expect(roomUnder()).toBe(withButton);

    await moveKeyboard(SCREEN_KEYBOARD);
    expect(roomUnder()).toBe(SCREEN_KEYBOARD);
    await moveKeyboard(0);
    expect(roomUnder()).toBe(withButton);

    expect(within(list()).queryByTestId('card-head')).toBeNull();
    expect(within(screen.getByTestId('card-over')).getByLabelText('Nom')).toBeVisible();
    expect(within(screen.getByTestId('card-tabs')).getAllByRole('tab')).toHaveLength(2);
  });

  test('At the largest text sizes all of the card scrolls', async () => {
    for (const [width, height, scale] of [
      [402, 874, 3.571],
      [375, 667, 1],
    ] as const) {
      await setWindow(width, height, scale);
      await openNew(OUTILS);
      await type('Nom', 'Outils');

      const head = within(within(list()).getByTestId('card-head'));
      expect(head.getAllByRole('tab')).toHaveLength(2);
      expect(within(list()).getByLabelText('Nom')).toBe(field('Nom'));
      for (const text of allTexts(list())) {
        expect(text.props.numberOfLines).toBeUndefined();
      }
      if (scale === 1) {
        expect(actionLabel()).toBe(takenHere('Outils'));
        expect(head.queryByText(takenHere('Outils'))).toBeNull();
        expect(screen.queryByRole('button', { name: 'Créer' })).toBeNull();
      } else {
        expect(screen.queryByTestId('card-bar')).toBeNull();
        expect(button('Créer')).toBeDisabled();
        expect(head.getByText(takenHere('Outils'))).toBeVisible();
      }
    }
  });

  test('at these sizes, the button of the bar writes', async () => {
    await setWindow(402, 874, 3.571);
    const app = await openNew();
    const said = announcements();
    expect(screen.getByText('Donne-lui un nom')).toBeVisible();
    await type('Nom', 'Jardin');
    // What is missing before anything is typed is no news.
    expect(said()).not.toContain('Donne-lui un nom');
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await press(button('Créer'));
    expect(screen.getAllByLabelText('Envoi au serveur…')).not.toHaveLength(0);
    held.release(writeAnswers.created(aCategory(12, 'Jardin')));
    await settle();

    expect(sent(app)).toEqual([['POST', '/api/categories', { name: 'Jardin', color: '#3F71D3' }]]);
  });

  test('the keyboard does not change what scrolls: the field typed in stays', async () => {
    await openNew(MAISON);
    const name = field('Nom');

    await moveKeyboard(SCREEN_KEYBOARD);
    await openTab('Couleur et icône');

    expect(field('Nom')).toBe(name);
    expect(within(list()).queryByTestId('card-head')).toBeNull();
  });

  test('A refused name brings the sheet back to its top, for a category', async () => {
    await setWindow(375, 667);
    const app = await openNew();
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken'));
    await setHeaderHeight(60);
    await type('Nom', 'Jardin');
    scrollCommands();

    await pressAction();

    expect(screen.getByText(`${quoted('Jardin')} existe déjà à la racine.`)).toBeVisible();
    // The header goes under the bar: the top of the list is its zero.
    expect(scrollCommands()).toEqual([{ y: 0, animated: true }]);
  });

  test('VoiceOver follows the place', async () => {
    await openNew(MAISON, MENAGE);
    await type('Nom', 'Tests');
    const said = announcements();

    expect(tab('Où la mettre').props.accessibilityState.selected).toBe(true);
    expect(tab('Couleur et icône').props.accessibilityState.selected).toBe(false);
    const menage = () => place('Ménage, dans Maison');
    expect(menage().props.accessibilityState.selected).toBe(false);
    expect(self().props.accessibilityLabel).toBe('Tests, nouvelle, au premier niveau');
    expect(self().props.accessible).toBe(true);
    expect(said()).toEqual([]);

    await press(menage());
    expect(said()).toEqual(['Tests, dans Maison › Ménage']);
    expect(menage().props.accessibilityState.selected).toBe(true);
  });

  test('each target is 44 points at least', async () => {
    await openNew(MAISON, MENAGE);
    const { target } = tokens.sizes;
    const heightOf = (host: ReturnType<typeof self>) => {
      const { height, minHeight } = styleOf(host);
      return Number(height ?? minHeight);
    };

    const targets = [
      ...screen.getAllByTestId('card-place'),
      ...screen.getAllByRole('tab'),
      button("Changer la couleur et l'icône"),
      button('Annuler'),
      field('Nom'),
      field('Description (facultative)'),
      field('Chercher dans tes catégories'),
    ];
    for (const each of targets) {
      expect(heightOf(each)).toBeGreaterThanOrEqual(target);
    }
    expect(action()).toBeVisible();
  });
});

/** Where the list starts in the window, under the header and the tabs. */
const LIST_TOP = 300;
/** Where the row touched is in the window, the list, down to its bottom, being scrolled by 200. */
function placeRow(label: string, y: number): void {
  const box = (top: number, height: number) => ({ x: 0, y: top, width: 402, height });
  jest
    .spyOn((View as unknown as Boxed).prototype, 'getBoundingClientRect')
    .mockImplementation(function (this: Drawn) {
      return this.props.accessibilityLabel === label ? box(y, 50) : box(LIST_TOP - 200, 60);
    });
  jest
    .spyOn((ScrollView as unknown as Boxed).prototype, 'getBoundingClientRect')
    .mockImplementation(() => box(LIST_TOP, 874 - LIST_TOP));
}

type Drawn = { props: { testID?: string; accessibilityLabel?: string } };
type Boxed = { prototype: { getBoundingClientRect: (this: Drawn) => object } };

describe('While a place is looked for, the header leaves its room', () => {
  const BAR = 60;
  const TABS = 64;
  /** The header of a proposal with a long description, as iOS lays it out, bar included. */
  const HEADER = 420;
  const layOut = (testID: string, height: number) =>
    fireEvent(screen.getByTestId(testID, { includeHiddenElements: true }), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 402, height } },
    });
  const search = () => field('Chercher dans tes catégories');
  const header = () => screen.getByTestId('card-over', { includeHiddenElements: true });
  /** Where the tabs and the list start, in the card. */
  const panelTop = () => Number(styleOf(screen.getByTestId('card-panel')).top);
  const openTall = async () => {
    await renderApp({
      content: {
        categories: [
          ...Array.from({ length: 30 }, (_, id) => aCategory(id + 10, `Rayon ${id + 10}`)),
          aCategory(7, 'Kubernetes', {
            status: 'proposed',
            description: 'Orchestration de conteneurs, '.repeat(5),
          }),
        ],
      },
      initialUrl: '/category/7?tab=place',
    });
    await setHeaderHeight(BAR);
    await layOut('card-over', HEADER);
    await layOut('card-tabs', TABS);
  };

  test('The header leaves its room to what is found', async () => {
    await openTall();
    expect(panelTop()).toBe(HEADER);
    const [name, place] = [field('Nom'), search()];
    const still = styleOf(header());

    await fireEvent(search(), 'focus');
    await moveKeyboard(SCREEN_KEYBOARD);

    // The tabs and the list go over it, up to the bar.
    expect(panelTop()).toBe(BAR);
    expect(styleOf(screen.getByTestId('card-panel')).backgroundColor).toBe(
      tokens.colors.light.background,
    );
    // Five rows at least, under the field.
    const fieldRoom = tokens.sizes.target + tokens.spacing.md;
    const left = 874 - BAR - TABS - fieldRoom - SCREEN_KEYBOARD;
    expect(left).toBeGreaterThan(5 * tokens.sizes.shelf);
    // What the tabs do not need goes.
    expect(screen.queryByText(/^Proposée par l'IA/)).toBeNull();
    // Nothing is mounted again: the keyboard would close.
    expect(search()).toBe(place);
    expect(screen.getByLabelText('Nom', { includeHiddenElements: true })).toBe(name);
    // The header stays where it is: its fields never go under the bar, which iOS veils.
    expect(styleOf(header())).toEqual(still);

    await fireEvent(search(), 'blur');
    await moveKeyboard(0);
    expect(panelTop()).toBe(HEADER);
    expect(screen.getByText(/^Proposée par l'IA/)).toBeVisible();
  });

  test('covered, the header is neither read nor touched', async () => {
    await openTall();
    expect(header().props.pointerEvents).toBe('auto');

    await fireEvent(search(), 'focus');
    expect(screen.queryByLabelText('Nom')).toBeNull();
    expect(screen.queryByRole('button', { name: "Changer la couleur et l'icône" })).toBeNull();
    expect(header().props.pointerEvents).toBe('none');
    expect(screen.getAllByRole('tab')).toHaveLength(2);

    await fireEvent(search(), 'blur');
    expect(field('Nom')).toBeVisible();
    expect(header().props.pointerEvents).toBe('auto');
  });

  test('from the top of the list, wherever it was', async () => {
    await openTall();
    await fireEvent.scroll(list(), { nativeEvent: { contentOffset: { x: 0, y: 30 } } });
    scrollCommands();

    await fireEvent(search(), 'focus');

    expect(scrollCommands()).toEqual([{ y: 0, animated: false }]);
  });

  test('another tab gives the header back, even while the field was typed in', async () => {
    await openTall();
    await fireEvent(search(), 'focus');

    await openTab('Couleur et icône');
    expect(panelTop()).toBe(HEADER);
    await openTab('Où la mettre');

    expect(panelTop()).toBe(HEADER);
  });

  test('where all of the card scrolls, the field goes to the top of what is seen', async () => {
    await setWindow(375, 667);
    await openNew(MAISON, MENAGE);
    await setHeaderHeight(BAR);
    await fireEvent(list(), 'layout', { nativeEvent: { layout: { height: 667 } } });
    jest
      .spyOn((View as unknown as Boxed).prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Drawn) {
        return { x: 0, y: this.props.testID === 'card-search' ? 420 : 0, width: 375, height: 60 };
      });
    scrollCommands();

    await fireEvent(search(), 'focus');

    const top = 420 - BAR - tokens.spacing.sm;
    expect(scrollCommands()).toEqual([{ y: top, animated: true }]);
    // Even with little found, the list is long enough to stay there.
    const { minHeight } = list().props.contentContainerStyle as { minHeight: number };
    expect(minHeight).toBe(top + 667);
  });
});

describe('a place touched near the button', () => {
  test('the list goes just far enough for the category to be seen under it', async () => {
    await openNew(MAISON, MENAGE);
    const bottom = 874 - roomUnder();
    scrollCommands();

    // The category was above: it leaves its room, 50 points, to the row touched.
    placeRow('Ménage, dans Maison', bottom - 60);
    await choose('Ménage, dans Maison');
    expect(scrollCommands()).toEqual([]);

    placeRow('Maison', bottom - 60);
    await choose('Maison');
    // 40 points of it would be hidden, and 8 are left under it.
    expect(scrollCommands()).toEqual([{ y: 200 + 48, animated: true }]);
    expect(rows()[2]).toBe('Ta catégorie, nouvelle, dans Maison');
  });

  test('the list goes back for a row half under the head', async () => {
    await openNew(MAISON, MENAGE);
    scrollCommands();

    // 20 points of it are hidden, and 8 are left over it; the category leaves 50 from above it.
    placeRow('Ménage, dans Maison', LIST_TOP - 20);
    await choose('Ménage, dans Maison');

    expect(scrollCommands()).toEqual([{ y: 200 - 20 - 8 - 50, animated: true }]);
  });

  test('With reduced motion the list goes there at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openNew(MAISON, MENAGE);
    await act(async () => undefined);
    scrollCommands();

    placeRow('Maison', 874 - roomUnder() - 10);
    await choose('Maison');

    expect(scrollCommands()).toMatchObject([{ animated: false }]);
  });
});
