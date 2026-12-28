// The header of the card that lands where the category it created lives (category-card design D11), on the
// app's real routes and on the real engine of Reanimated.
import {
  AccessibilityInfo,
  Dimensions,
  ScrollView,
  StyleSheet,
  View,
  type ViewProps,
} from 'react-native';

import { givenAnimation } from '@/testing/motion';
import { resetSettings, tellSetting } from '@/testing/settings';
// Before the app, whose test library puts the mock of Reanimated back for what is loaded after it.
import './CategoryFlight';

import { router } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { setFontScale, SHOWN } from '@/features/library/__fixtures__/entries';
import { aCategory, anItem, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  goBack,
  press,
  pressTab,
  renderApp,
  scrollCommands,
  scrollTo,
  setHeaderHeight,
  setSafeArea,
  settle,
  styleOf,
  topTitle,
  typeSearch,
  type App,
} from '@/testing/renderApp';
import { categoryFill } from '@/ui/colour';
import { movements } from '@/ui/motion/movements';

import * as card from '../__fixtures__/categoryCard';
import { row } from '../__fixtures__/shelves';
import { category, newCategory, showSheet } from '../sheet/__fixtures__/filingSheet';

jest.unmock('react-native-reanimated');

const GREEN = '#32851B';
const [CUISINE, TECH, DEV, VOYAGES, NEW] = [2, 9, 10, 7, 40];
const CATEGORIES = [
  aCategory(CUISINE, 'Cuisine'),
  aCategory(TECH, 'Tech'),
  aCategory(DEV, 'Dev', { parent_id: TECH }),
  aCategory(VOYAGES, 'Voyages'),
];
const JARDIN = aCategory(NEW, 'Jardin', {
  color: GREEN,
  display_color: GREEN,
  icon: 'leaf',
  display_icon: 'leaf',
});

type Box = { x: number; y: number; width: number; height: number };
const HEADER: Box = { x: 0, y: 0, width: 402, height: 420 };
const TILE: Box = { x: 209, y: 300, width: 177, height: 132 };
const WINDOW = 874;
/** The height of a sheet, and of one over it (seen on the simulator, design D11). */
const [SHEET, OVER_IT] = [812, 802];

/** Where iOS has what lands and where: by its label, from the top of what it is in. */
let places: Record<string, Box> = {};
/** The height of the sheet of the card, and of the one that shows the row; null for a screen. */
let sheets: { card: number; row: number | null } = { card: SHEET, row: null };
/** Where the shelves were scrolled to when `places` was written, and what iOS folds at their first scroll. */
let shelves = { from: 0, folds: 0 };

/** How long iOS takes to tell React Native where a scroll brought the list (ms, seen on the simulator). */
const TOLD_MS = 110;
/** The last scroll asked of the shelves, and when their place was first looked at after it. */
let asked: { y: number; at: number } | null = null;

/** How far the shelves took what is in them since, as React Native knows it: iOS moves what jest does not. */
function shelvesWent(): number {
  const { scrollTo: command } = (
    ScrollView as unknown as { prototype: { scrollTo: jest.Mock<void, [{ y: number }]> } }
  ).prototype;
  const last = command.mock.calls.at(-1);
  if (sheets.row !== null || last === undefined) {
    return 0;
  }
  const [{ y }] = last;
  if (asked?.y !== y) {
    asked = { y, at: Date.now() };
  }
  return Date.now() - asked.at < TOLD_MS ? 0 : y - shelves.from + shelves.folds;
}

const setWindow = (fontScale: number = 1) =>
  act(async () => Dimensions.set({ window: { width: 402, height: WINDOW, fontScale, scale: 3 } }));

const isHeader = ({ testID }: ViewProps) => testID === 'card-header';

beforeEach(async () => {
  resetSettings();
  places = {};
  sheets = { card: SHEET, row: null };
  shelves = { from: 0, folds: 0 };
  asked = null;
  await setWindow();
  const { prototype } = View as unknown as { prototype: { getBoundingClientRect: () => Box } };
  jest.spyOn(prototype, 'getBoundingClientRect').mockImplementation(function (this: {
    props: ViewProps;
  }) {
    const { testID, accessibilityLabel = '' } = this.props;
    const name = isHeader(this.props) ? 'header' : accessibilityLabel.split(', ')[0]!;
    const isPlaced = isHeader(this.props) || testID === 'category' || testID === 'filing-content';
    const none = { x: 0, y: 0, width: 0, height: 0 };
    const place =
      (isPlaced ? places[testID === 'filing-content' ? 'content' : name] : null) ?? none;
    return testID === 'category' ? { ...place, y: place.y - shelvesWent() } : place;
  });
  // What React Native tells of the views around: jest has none.
  Object.defineProperty(prototype, 'parentElement', {
    configurable: true,
    get(this: { props: ViewProps }) {
      const around = (height: number, parentElement: object | null) => ({
        getBoundingClientRect: () => ({ x: 0, y: 0, width: 402, height }),
        parentElement,
      });
      const sheet = isHeader(this.props) ? sheets.card : sheets.row;
      const app = around(WINDOW, null);
      // A list in it may be as high as anything.
      return around(860, sheet === null ? app : around(sheet, app));
    },
  });
});

afterEach(async () => {
  jest.restoreAllMocks();
  putBack();
  delete (View as unknown as { prototype: { parentElement?: object } }).prototype.parentElement;
  await setFontScale();
  await tearDown();
});

const landing = () => screen.queryByTestId('category-flight', { includeHiddenElements: true });
const part = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });

/** From where to where the header goes, in the window, and in which time. */
function flight(): { from: Box; to: Box; lasts: unknown } {
  const ground = part('flight-ground');
  const { left, top, width, height } = styleOf(ground) as Record<string, number>;
  const from = { x: left!, y: top!, width: width!, height: height! };
  const given = givenAnimation(ground)!;
  const { to: end } = given.animationName as { to: { transform: Record<string, number>[] } };
  const { translateX, translateY, scaleX, scaleY } = Object.assign({}, ...end.transform) as Record<
    string,
    number
  >;
  const [toWidth, toHeight] = [from.width * scaleX!, from.height * scaleY!];
  return {
    from,
    to: {
      x: Math.round(from.x + from.width / 2 + translateX! - toWidth / 2),
      y: Math.round(from.y + from.height / 2 + translateY! - toHeight / 2),
      width: Math.round(toWidth),
      height: Math.round(toHeight),
    },
    lasts: given.animationDuration,
  };
}

/** The shelves, their categories folded. */
async function openShelves(scale?: number): Promise<App> {
  await setWindow(scale);
  const app = await renderApp({ content: { categories: CATEGORIES } });
  await pressTab('library');
  return app;
}

/** Creates it by the card that is open: what is seen once iOS has told where the shelves are. */
async function create(app: App, created: typeof JARDIN): Promise<void> {
  app.writes.answer(writeAnswers.created(created));
  // The sync that follows brings it.
  app.server.answer(answers.page(lastPage({ categories: [created] }, `T${created.id}`)));
  await card.type('Nom', created.name);
  await press(card.button(/^Créer( «|$)/));
  await settle(200);
}

const tellIphone = (setting: 'reduceMotionChanged' | 'screenReaderChanged') =>
  act(async () => tellSetting(setting, true));

/** The bars over the shelves, and what is left between them. */
const [BAR, TABS] = [116, 84];
const MIDDLE = (BAR + WINDOW - TABS) / 2;
const middleOf = ({ y, height }: Box) => y + height / 2;
async function setBars(): Promise<void> {
  await setHeaderHeight(BAR);
  await setSafeArea({ top: 62, bottom: 34, inTabs: TABS, height: WINDOW });
}

/** Takes away what `layOutList` said. */
let putBack = (): unknown => undefined;
/** Where iOS has the content of the list, from the top of the window, and how high it is. */
function layOutList(content: { y: number; height: number }): void {
  const { prototype } = ScrollView as unknown as {
    prototype: { getInnerViewRef: () => unknown; getBoundingClientRect: () => Box };
  };
  // React Native's are mocks already, which `restoreAllMocks` leaves with what they were given.
  const { getBoundingClientRect, getInnerViewRef } = prototype;
  putBack = () => Object.assign(prototype, { getBoundingClientRect, getInnerViewRef });
  prototype.getBoundingClientRect = () => ({ x: 0, y: 0, width: 402, height: WINDOW });
  prototype.getInnerViewRef = () => ({
    getBoundingClientRect: () => ({ x: 0, width: 402, ...content }),
  });
}

/** How far on its way what moves with this curve is, from 0 to 1, at this part of its time. */
function progressAt([x1, y1, x2, y2]: readonly number[], time: number): number {
  const at = (t: number, one: number, two: number) =>
    3 * (1 - t) ** 2 * t * one + 3 * (1 - t) * t ** 2 * two + t ** 3;
  let [low, high] = [0, 1];
  for (let step = 0; step < 40; step += 1) {
    const middle = (low + high) / 2;
    [low, high] = at(middle, x1!, x2!) < time ? [middle, high] : [low, middle];
  }
  return at(low, y1!, y2!);
}

describe('A category just created lands where it lives', () => {
  test.each(SHOWN)('The header lands on the tile of a new root, %s', async (_, scale) => {
    const app = await openShelves(scale);
    places = { header: HEADER, Jardin: TILE };
    await card.openNew();
    expect(landing()).toBeNull();

    await create(app, JARDIN);

    // There from the start, under it.
    expect(row('Jardin')).toBeVisible();
    // The sheet starts 62 points down the window, which its views do not say.
    expect(flight()).toEqual({ from: { ...HEADER, y: 62 }, to: TILE, lasts: 560 });
    expect(styleOf(part('flight-ground')).backgroundColor).toBe(categoryFill(GREEN).fill);
    const [icon] = landing()!.queryAll((node) => /SymbolModule/.test(node.type));
    expect(icon!.props.name).toBe('leaf');
    // It takes no touch, and nothing reads it.
    expect(StyleSheet.flatten(landing()!.props.style)).toMatchObject({ position: 'absolute' });
    expect(landing()!.props.pointerEvents).toBe('none');
    expect(screen.queryByTestId('category-flight')).toBeNull();
    // It fades by itself, once it is there and not on its way: it starts gently, and is seen to go.
    const fades = givenAnimation(part('flight-fade'))!;
    expect(fades.animationDuration).toBe(560);
    const { from, to: end, ...between } = fades.animationName as Record<string, object>;
    expect([from, end]).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    const [[starts, whole]] = Object.entries(between) as [[string, object]];
    expect(whole).toEqual({ opacity: 1 });
    expect(progressAt(movements.land.curve, Number.parseFloat(starts) / 100)).toBeGreaterThan(0.98);
    expect(progressAt(movements.land.curve, 50 / 560)).toBeLessThan(0.05);

    await settle(600);
    expect(landing()).toBeNull();
    expect(row('Jardin')).toBeVisible();
  });

  test('A subcategory lands on its row', async () => {
    const app = await openShelves();
    await setBars();
    await scrollTo(100);
    shelves.from = 100;
    const line = { x: 18, y: 1200, width: 366, height: 48 };
    places = { header: HEADER, Rust: line };
    await card.openNew();
    await card.choose('Dev, dans Tech');
    scrollCommands();

    await create(app, aCategory(NEW, 'Rust', { parent_id: DEV }));

    expect(row('Tech').props.accessibilityState.expanded).toBe(true);
    expect(row('Dev').props.accessibilityState.expanded).toBe(true);
    // The list goes to it at once, and it lands where the row is then.
    const [scrolled, ...others] = scrollCommands() as { y: number; animated: boolean }[];
    expect(others).toEqual([]);
    expect(scrolled!.animated).toBe(false);
    const { to } = flight();
    expect(to).toEqual({ ...line, y: line.y - (scrolled!.y - 100) });
    // In the middle of what is seen: at the bottom, « … est dans … » would be over it.
    expect(middleOf(to)).toBe(MIDDLE);

    // Once only: the shelves then go where the finger wants.
    await settle(600);
    await press(row('Cuisine'));
    await goBack();
    await press(row('Tech'));
    expect(scrollCommands()).toEqual([]);
  });

  test('one above what is in sight brings the list back to it', async () => {
    const app = await openShelves();
    await setBars();
    await scrollTo(900);
    shelves.from = 900;
    places = { header: HEADER, Jardin: { ...TILE, y: -300 } };
    await card.openNew();
    scrollCommands();

    await create(app, JARDIN);

    const [scrolled] = scrollCommands() as { y: number }[];
    expect(flight().to.y).toBe(-300 - (scrolled!.y - 900));
    expect(middleOf(flight().to)).toBe(MIDDLE);
  });

  test('shelves that have not scrolled yet go to it from under their large title', async () => {
    const app = await openShelves();
    await setBars();
    // iOS tells nothing before the first scroll: the title and the search are still unfolded.
    const top = BAR + 102;
    layOutList({ y: top, height: 3000 });
    shelves = { from: -top, folds: 102 };
    places = { header: HEADER, Jardin: { ...TILE, y: 1200 } };
    await card.openNew();
    scrollCommands();

    await create(app, JARDIN);

    const [scrolled] = scrollCommands() as { y: number }[];
    const { to } = flight();
    expect(middleOf({ ...TILE, y: 1200 - (scrolled!.y - -top) })).toBe(MIDDLE);
    // iOS folds the title then, and takes the content up by as much: the header goes where the tile is.
    expect(to.y).toBe(1200 - (scrolled!.y - -top) - 102);
  });

  test.each([
    ['its last place', { y: -600, height: 1500 }, 760, 1500 - WINDOW + TABS],
    ['its top', { y: -300, height: 3000 }, -100, -BAR],
  ])('the list stops at %s, and the header with it', async (_, content, y, end) => {
    const app = await openShelves();
    await setBars();
    layOutList(content);
    shelves.from = -content.y;
    places = { header: HEADER, Jardin: { ...TILE, y } };
    await card.openNew();
    scrollCommands();

    await create(app, JARDIN);

    expect(scrollCommands()).toEqual([{ y: end, animated: false }]);
    expect(flight().to.y).toBe(y - (end + content.y));
  });

  test('a list already at its last place stays there, and the header goes at once', async () => {
    const app = await openShelves();
    await setBars();
    const end = 1500 - WINDOW + TABS;
    layOutList({ y: -end, height: 1500 });
    shelves.from = end;
    places = { header: HEADER, Jardin: { ...TILE, y: 640 } };
    await card.openNew();
    scrollCommands();

    await create(app, JARDIN);

    expect(scrollCommands()).toEqual([]);
    expect(flight().to.y).toBe(640);
  });

  test.each([
    ['well in sight', { ...TILE, y: 400 }, null],
    ['under the message at the bottom', { ...TILE, y: 640 }, MIDDLE - TILE.height / 2],
    ['higher than what is seen', { ...TILE, y: 1200, height: 900 }, BAR + 8],
  ])('one %s', async (_, place, brought) => {
    const app = await openShelves();
    await setBars();
    await scrollTo(500);
    shelves.from = 500;
    places = { header: HEADER, Jardin: place };
    await card.openNew();
    scrollCommands();

    await create(app, JARDIN);

    expect(flight().to.y).toBe(brought ?? place.y);
    expect(scrollCommands()).toHaveLength(brought === null ? 0 : 1);
  });

  test('its place is given once: a search closed later does not bring the shelves back', async () => {
    const app = await openShelves();
    await setBars();
    places = { header: HEADER, Jardin: { ...TILE, y: 1200 } };
    await card.openNew();
    await create(app, JARDIN);
    await settle(600);

    await typeSearch('chou');
    scrollCommands();
    await typeSearch('');
    await settle();

    expect(row('Jardin')).toBeVisible();
    expect(scrollCommands()).toEqual([]);
    expect(landing()).toBeNull();
  });

  test('Nothing waits for the landing', async () => {
    const app = await openShelves();
    places = { header: HEADER, Jardin: TILE };
    await card.openNew();
    await create(app, JARDIN);
    expect(landing()).not.toBeNull();

    await press(row('Cuisine'));

    expect(landing()).toBeNull();
    expect(topTitle('library')).toBe('Cuisine');
  });

  describe('Nothing flies where the place is not seen', () => {
    test.each([
      ['reduced motion', 'reduceMotionChanged'],
      ['VoiceOver, whose focus an overlay would take', 'screenReaderChanged'],
    ] as const)('with %s, the list still goes to it', async (_, setting) => {
      const app = await openShelves();
      await tellIphone(setting);
      await scrollTo(100);
      places = { header: HEADER, Jardin: { ...TILE, y: 1200 } };
      await card.openNew();
      scrollCommands();

      await create(app, JARDIN);

      expect(landing()).toBeNull();
      expect(row('Jardin')).toBeVisible();
      expect(scrollCommands()).toHaveLength(1);
    });

    test('during a search', async () => {
      const app = await openShelves();
      places = { header: HEADER, Rust: TILE, Jardin: TILE };
      await typeSearch('chou');
      await act(async () => router.push(`/category/new?parent=${DEV}`));
      await settle();

      await create(app, aCategory(NEW, 'Rust', { parent_id: DEV }));
      expect(landing()).toBeNull();

      await typeSearch('');
      expect(landing()).toBeNull();
      expect(row('Rust')).toBeVisible();
    });

    test('over the page of a category', async () => {
      const app = await openShelves();
      places = { header: HEADER, Jardin: TILE };
      await press(row('Voyages'));
      await settle();
      await act(async () => router.push('/category/new'));
      await settle();
      scrollCommands();

      await create(app, JARDIN);
      expect(topTitle('library')).toBe('Voyages');
      expect(landing()).toBeNull();
      expect(scrollCommands()).toEqual([]);

      await goBack();
      expect(landing()).toBeNull();
      expect(row('Jardin')).toBeVisible();
    });

    test('from a card closed before the answer', async () => {
      const app = await openShelves();
      places = { header: HEADER, Jardin: { ...TILE, y: 1200 } };
      await card.openNew();
      const held = app.writes.hold();
      app.writes.answer(held.answer);
      await card.type('Nom', 'Jardin');
      await press(card.action());
      await card.cancel();

      app.server.answer(answers.page(lastPage({ categories: [JARDIN] }, 'T40')));
      scrollCommands();
      await act(async () => held.release(writeAnswers.created(JARDIN)));
      await settle(50);

      expect(landing()).toBeNull();
      expect(row('Jardin')).toBeVisible();
      // The user is elsewhere on them by now.
      expect(scrollCommands()).toEqual([]);
    });
  });

  test('a place that is not found leaves nothing on the screen', async () => {
    const app = await openShelves();
    places = { header: HEADER };
    await card.openNew();
    await create(app, JARDIN);
    expect(landing()).not.toBeNull();
    // Waiting where it was, it goes nowhere.
    expect(givenAnimation(part('flight-ground'))).toBeNull();

    await settle(900);

    expect(landing()).toBeNull();
    expect(row('Jardin')).toBeVisible();
  });
});

describe('« Ranger » creates a category by its card', () => {
  const MAISON = 4;
  const HOUSE = [
    aCategory(MAISON, 'Maison'),
    aCategory(5, 'Travaux', { parent_id: MAISON }),
    aCategory(CUISINE, 'Cuisine'),
  ];

  test('The header of the card lands on the row of the new category', async () => {
    sheets = { card: OVER_IT, row: SHEET };
    const app = await showSheet(anItem({ category_id: 5 }), { categories: HOUSE });
    const line = { x: 16, y: 1500, width: 370, height: 54 };
    places = {
      header: HEADER,
      Électricité: line,
      Peinture: line,
      content: { x: 0, y: 0, width: 402, height: 3000 },
    };
    await newCategory();
    scrollCommands();

    await create(app, aCategory(NEW, 'Électricité', { parent_id: MAISON }));

    expect(category('Électricité').props.accessibilityState.checked).toBe(true);
    const y = (scrollCommands() as { y: number }[]).at(-1)!.y;
    expect(flight()).toEqual({
      // Of the card, over the sheet; then of the row, in the sheet under it.
      from: { ...HEADER, y: WINDOW - OVER_IT },
      to: { ...line, y: Math.round(line.y - y) + (WINDOW - SHEET) },
      lasts: 560,
    });
    await settle(600);
    expect(landing()).toBeNull();

    await tellIphone('reduceMotionChanged');
    await newCategory();
    await create(app, aCategory(NEW + 1, 'Peinture', { parent_id: MAISON }));
    expect(category('Peinture').props.accessibilityState.checked).toBe(true);
    expect(landing()).toBeNull();
  });

  /** Creates Électricité from a sheet whose head is measured; the row is then `y` down its content. */
  const createAt = async (y: number) => {
    sheets = { card: OVER_IT, row: SHEET };
    const app = await showSheet(anItem({ category_id: 5 }), { categories: HOUSE });
    await headIs(HEAD);
    places = {
      header: HEADER,
      Électricité: { x: 16, y, width: 370, height: 54 },
      content: { x: 0, y: 0, width: 402, height: 3000 },
    };
    await newCategory();
    const created = aCategory(NEW, 'Électricité', { parent_id: MAISON });
    app.writes.answer(writeAnswers.created(created));
    app.server.answer(answers.page(lastPage({ categories: [created] }, 'T40')));
    await card.type('Nom', 'Électricité');
    scrollCommands();
    await fireEvent.press(card.button(/^Créer( «|$)/));
    return (scrollCommands() as { y: number }[]).at(-1)!.y;
  };
  const [HEAD, LINE] = [270, 52];
  /** The head with its chips, as iOS lays it out. */
  const headIs = (height: number) =>
    // The card may still be over it.
    fireEvent(part('filing-head'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 402, height } },
    });

  test('the chips that take a line then take neither the row nor VoiceOver from it', async () => {
    const focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation();
    const y = await createAt(1500);
    focused.mockClear();

    // The chip of the new one is longer. iOS has told nothing of the scroll.
    await headIs(HEAD + LINE);

    // The content goes down by a line, and the list with it: the row is where the header goes.
    expect(scrollCommands()).toEqual([{ y: y + LINE, animated: false }]);
    await settle(50);
    expect(flight().to.y).toBe(1500 - y + WINDOW - SHEET);
    await settle(600);
    expect(focused.mock.calls.map(([, event]) => event)).toEqual(['focus']);
    expect(focused.mock.calls[0]![0]).toMatchObject({
      props: { accessibilityLabel: expect.stringMatching(/^Électricité/) },
    });
  });

  test('a line they give back at the top of the list takes the row up, and the header', async () => {
    const top = await createAt(100);

    await headIs(HEAD - LINE);

    expect(scrollCommands()).toEqual([{ y: top, animated: false }]);
    await settle(50);
    expect(flight().to.y).toBe(100 - top + WINDOW - SHEET - LINE);
  });

  test('closed meanwhile, the sheet leaves nothing of it', async () => {
    sheets = { card: OVER_IT, row: SHEET };
    const app = await showSheet(anItem({ category_id: 5 }), { categories: HOUSE });
    places = { header: HEADER, Électricité: TILE };
    await newCategory();
    await create(app, aCategory(NEW, 'Électricité', { parent_id: MAISON }));
    expect(landing()).not.toBeNull();

    await press(screen.getByRole('button', { name: 'Annuler' }));

    expect(landing()).toBeNull();
  });
});
