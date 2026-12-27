// The page of a category opens on a header in its colour (library-tiles design D4), and its native bar
// is readable at every scroll: on the real engine of Reanimated and on the app's real routes. jest lays
// nothing out: the places are told here, those of an iPhone of 402 × 874 points.
import { AccessibilityInfo, Dimensions, processColor } from 'react-native';
import * as ReactNative from 'react-native';

// What moves here, before the app, whose test library puts the mock of Reanimated back for what is
// loaded after it.
import '@/features/today/usePageScroll';
import '@/features/today/scene/SceneStrip';
import '../shelves/Shore';
import './HeaderStrip';
import './useStrip';
import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import { INK_LINE } from '@/ui/art/InkLine';
import * as inkPattern from '@/ui/art/InkPattern';
import { categoryPattern } from '@/ui/art/patternOf';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';
import { categoryFill, contrast } from '@/ui/colour';
import * as headerIcons from '@/ui/headerIcon';
import * as largeTitle from '@/ui/largeTitle';
import '@/ui/art/InkThread';
import '@/ui/motion/ElasticReveal';
import '@/ui/motion/Odometer';

import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { aCategory, anItem } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  categoryIconIn,
  endOpening,
  goBack,
  inLibraryList,
  inTop,
  listedTitles,
  openList,
  press,
  pressTab,
  readTexts,
  renderApp,
  searchBarProps,
  setHeaderHeight,
  setSafeArea,
  settle,
  statusBar,
  styleOf,
  textOf,
  topBar,
  topBarItems,
  topScrollEdge,
  topTitle,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { setFontScale } from '../__fixtures__/entries';
import { heldCopy } from '../__fixtures__/heldCopy';
import type { ListScope } from '../scope';

jest.unmock('react-native-reanimated');

const [INK, IVORY] = [tokens.colors.light.text, tokens.colors.dark.text];
const WHITE = '#FFFFFF';
const [ORANGE, OCHRE, GREEN] = ['#BC5805', '#946F04', '#32851B'];
/** The palette, then colours outside it: darkened or not, light, pale, black, white. */
const COLOURS = [
  ...CATEGORY_PALETTE.map(({ stored }) => stored),
  ...['#3A5BC7', '#FFE600', '#F4C7D9', '#FFFFFF', '#000000'],
];

const hidden = { includeHiddenElements: true };
const jestWindow = Dimensions.get('window');

/** An iPhone: its window, its status bar, and its native bar with the title folded, then unfolded. */
const PHONE = { width: 402, height: 874, top: 62, bar: 116, unfolded: 220 };
let phone = PHONE;
/** How high the header of the page is laid out. */
const HEAD = 160;
/** Where the last of its colour has just gone under the bar, as iOS counts the scroll. */
const PASSED =
  HEAD - ((INK_LINE.height - INK_LINE.lowest) * PHONE.width) / INK_LINE.width - PHONE.bar;

const page = () => inTop('library');
const list = () => inLibraryList();
const drawn = (testID: string) => page().getByTestId(testID, hidden);
const header = () => drawn('category-header');
const has = (testID: string) => page().queryAllByTestId(testID, hidden).length > 0;

const tint = (colour: string) => processColor(colour);

function aRoot(display_color: string, name = 'Cuisine', id = 3) {
  return aCategory(id, name, { color: display_color, display_color });
}
const pageOf = ({ id, name, display_color }: ReturnType<typeof aCategory>): ListScope => ({
  kind: 'category',
  id,
  name,
  colour: display_color,
});

let scrollNative: (y: number, ms?: number) => Promise<void>;
let mockScheme: 'light' | 'dark' = 'light';

/** What iOS lays out: its bars, then the header of the page. */
async function layOutPage(head = HEAD): Promise<void> {
  await setSafeArea({ top: phone.top, bottom: 83, height: phone.height });
  await setHeaderHeight(phone.unfolded);
  if (has('category-header')) {
    await fireEvent(header(), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: phone.width, height: head } },
    });
  }
  await settle(50);
}

/** The page of a root, laid out, at its top. */
async function showPage(category = aRoot(ORANGE), options: AppOptions = {}) {
  scrollNative = followNativeScroll();
  const app = await renderApp({
    content: {
      categories: [category],
      items: [anItem({ title: 'Tarte tatin', category_id: category.id })],
    },
    ...options,
  });
  await openList(pageOf(category));
  await layOutPage();
  return app;
}

/** Scrolls there and stays: what moves by itself has ended, and iOS has told the height of its bar. */
async function restAt(y: number): Promise<void> {
  const bar = Math.min(Math.max(-y, phone.bar), phone.unfolded);
  await setHeaderHeight(bar);
  await scrollNative(y);
  await act(async () => jest.advanceTimersByTime(250));
}
const toTop = () => restAt(-phone.unfolded);

/** What is written on the bar, the clock and the search included. */
const bar = () => {
  const { titleColor, largeTitleColor, color, userInterfaceStyle } = topBar('library');
  const { textColor, tintColor: caret } = searchBarProps();
  return {
    title: titleColor,
    large: largeTitleColor,
    back: color,
    glass: userInterfaceStyle,
    icons: [...new Set(topBarItems('library').map(({ tintColor }) => tintColor))],
    clock: statusBar(),
    typed: textColor,
    caret,
  };
};
const onHeader = (on: string) => ({
  title: on,
  large: on,
  back: on,
  glass: on === WHITE ? 'dark' : 'light',
  icons: [tint(on)],
  clock: on === WHITE ? 'light' : 'dark',
  typed: on,
  caret: on,
});
/** Past the header; its large title, folded, is on nothing. */
const onPage = (scheme: 'light' | 'dark' = 'light') => ({
  title: tokens.colors[scheme].text,
  back: tokens.colors[scheme].accent,
  glass: scheme,
  icons: [tint(tokens.colors[scheme].text)],
  clock: scheme === 'dark' ? 'light' : 'dark',
  typed: tokens.colors[scheme].text,
  caret: tokens.colors[scheme].accent,
});

/** The colours written in the header, the chips aside. */
const writtenIn = (element: ReturnType<typeof header>) =>
  allTexts(element).map((text) => styleOf(text).color);

beforeEach(async () => {
  mockScheme = 'light';
  phone = PHONE;
  jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => mockScheme);
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  await act(async () =>
    Dimensions.set({
      window: { ...jestWindow, width: PHONE.width, height: PHONE.height, fontScale: 1 },
    }),
  );
});

afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => Dimensions.set({ window: jestWindow }));
  await tearDown();
});

describe('The page of a category opens on a header in its colour', () => {
  test('The header has the colour of the category', async () => {
    for (const [colour, on] of [
      [ORANGE, WHITE],
      [OCHRE, INK],
    ] as const) {
      await showPage(aRoot(colour));

      const { fill } = categoryFill(colour);
      const [ground, line] = [drawn('category-fill'), drawn('ink-line')];
      // Under the bar and all that a pull uncovers, as well as behind what the header says.
      expect(styleOf(ground)).toMatchObject({
        position: 'absolute',
        top: -PHONE.height,
        bottom: 0,
        backgroundColor: fill,
      });
      expect(bar()).toEqual(onHeader(on));
      // Nothing of iOS's own between the bar and that colour.
      expect(topBar('library')).toMatchObject({ translucent: true, hideShadow: true });
      expect(topScrollEdge('library')).toBe('hidden');
      expect(categoryIconIn(header())?.colour).toBe(on);
      expect(within(header()).getByLabelText('1 élément')).toBeVisible();
      expect(new Set(writtenIn(header()))).toEqual(new Set([on]));
      // Ended by the ink line, over the page.
      expect(within(header()).getByTestId('ink-line', hidden)).toBe(line);
      expect(styleOf(drawn('ink-line-below')).tintColor).toBe(tokens.colors.light.background);
    }

    await openList({ kind: 'all' });
    expect(['category-header', 'header-strip', 'ink-line'].filter(has)).toEqual([]);
    expect(topTitle('library')).toBe('Tous les éléments');
    expect(topBar('library')).toMatchObject({ userInterfaceStyle: 'light' });
    expect(topBar('library').largeTitleColor).toBeUndefined();
    expect(topScrollEdge('library')).toBe('automatic');
    expect(new Set(topBarItems('library').map(({ tintColor }) => tintColor))).toEqual(
      new Set([tint(INK)]),
    );
  });

  test('The header has its colour before the page is read', async () => {
    const copy = heldCopy();
    scrollNative = followNativeScroll();
    const cuisine = aRoot(ORANGE);
    await renderApp({
      content: { categories: [cuisine], items: [anItem({ category_id: 3 })] },
      openDb: copy.openDb,
    });
    await pressTab('library');
    copy.hold();

    await press(list().getByRole('button', { name: /^Cuisine, / }));
    await settle(50);

    const { fill } = categoryFill(ORANGE);
    const ground = () => styleOf(drawn('category-fill')).backgroundColor;
    expect(ground()).toBe(fill);
    expect(bar()).toEqual(onHeader(WHITE));
    expect(page().queryByText(/élément/)).toBeNull();

    copy.release();
    await settle();
    expect(within(header()).getByLabelText('1 élément')).toBeVisible();
    expect(ground()).toBe(fill);
    expect(bar()).toEqual(onHeader(WHITE));
  });

  test('while the library was never received, it has its colour and says no number', async () => {
    scrollNative = followNativeScroll();
    await renderApp({ server: (server) => server.answer(answers.never()) });

    await openList(pageOf(aRoot(ORANGE)));

    expect(page().getByText('Première synchronisation')).toBeVisible();
    expect(styleOf(drawn('category-fill')).backgroundColor).toBe(categoryFill(ORANGE).fill);
    expect(bar()).toEqual(onHeader(WHITE));
    expect(page().queryByText(/élément/)).toBeNull();
    expect(topBarItems('library')).toHaveLength(1);
  });

  test('The header follows the colour of its category', async () => {
    const app = await showPage(aRoot(ORANGE));

    await app.syncs({ categories: [aRoot(GREEN)] });
    const green = { ...styleOf(drawn('category-fill')) };
    expect(green.backgroundColor).toBe(categoryFill(GREEN).fill);
    expect(styleOf(drawn('header-strip-fill')).backgroundColor).toBe(green.backgroundColor);

    await app.syncs({ categories: [aRoot(OCHRE, 'Recettes')] }, 'T10');
    expect(bar()).toEqual(onHeader(INK));
    await app.syncs({ categories: [aRoot(GREEN, 'Recettes')] }, 'T11');

    await app.syncs({ deletedCategories: [3] }, 'T12');
    expect(topTitle('library')).toBe('Recettes');
    expect(styleOf(drawn('category-fill'))).toEqual(green);
    expect(bar()).toEqual(onHeader(WHITE));
  });

  test('A category has the same pattern on its tile and on its page', async () => {
    /** Which curves, turned how, and around which point of their drawing. */
    const curvesOf = (surface: 'category' | 'category-header') => {
      const image = within(drawn(surface)).getByTestId('ink-pattern-image', hidden);
      const { width, height, marginLeft, marginTop, transform } = styleOf(image);
      const middle = [
        Number(marginLeft) / Number(width),
        Number(marginTop) / Number(height),
      ] as const;
      return { source: image.props.source, transform, at: middle.map((part) => part.toFixed(6)) };
    };
    const onTile = () => curvesOf('category');
    const onPage = () => curvesOf('category-header');
    scrollNative = followNativeScroll();
    const app = await renderApp({
      content: { categories: [aRoot(ORANGE)], items: [anItem({ category_id: 3 })] },
    });
    await pressTab('library');
    const first = onTile();

    await press(list().getByRole('button', { name: /^Cuisine, / }));
    await settle();
    expect(topTitle('library')).toBe('Cuisine');
    expect(onPage()).toEqual(first);

    // Renamed, recoloured, then moved under another one: no longer a tile.
    await app.syncs({ categories: [aRoot(GREEN, 'Recettes')] });
    expect(topTitle('library')).toBe('Recettes');
    expect(onPage()).toEqual(first);
    await goBack();
    await settle();
    expect(onTile()).toEqual(first);
    await app.syncs(
      {
        categories: [
          { ...aRoot(GREEN, 'Recettes'), parent_id: 9 },
          aCategory(9, 'Maison', { position: 0 }),
        ],
      },
      'T10',
    );
    await openList(pageOf(aRoot(GREEN, 'Recettes')));
    expect(page().getByLabelText('Maison · 1 élément')).toBeVisible();
    expect(onPage()).toEqual(first);
  });

  test('its curves start above what it says, under the title, and end with it', async () => {
    await showPage();

    const frame = drawn('category-curves');
    expect(styleOf(frame)).toMatchObject({ top: -200, bottom: 0, overflow: 'hidden' });
    // The drawing keeps its place however high the header is, and is large enough for it.
    const [box] = frame.children as (typeof frame)[];
    expect(styleOf(box!).height).toBe(540);
    // A long pull shows where they start: they come out of the fill.
    const { fill } = categoryFill(ORANGE);
    expect(styleOf(drawn('category-curves-start')).backgroundImage).toBe(
      `linear-gradient(to bottom, ${fill}, ${fill}00)`,
    );
  });

  test('what it says ends where the ink line begins', async () => {
    await showPage();

    const { aspectRatio, bottom } = styleOf(drawn('ink-line'));
    const line = PHONE.width / Number(aspectRatio) + Number(bottom);
    const room = Number(styleOf(header()).paddingBottom);
    // Less, the line would cover the subcategories.
    expect(room).toBeGreaterThanOrEqual(line);
    expect(room).toBeLessThan(line + 2);
  });

  test('the line of the sync is under it, in the colours of the page', async () => {
    await showPage(undefined, { server: (server) => server.answer(answers.noAnswer()) });

    const line = page().getByText(/^Hors ligne/);
    expect(line).toBeVisible();
    expect(styleOf(line).color).toBe(tokens.colors.light.textMuted);
    expect(within(header()).queryByText(/^Hors ligne/)).toBeNull();
    const texts = readTexts(drawn('library-list')).map(textOf);
    expect(texts[texts.indexOf('1 élément') + 1]).toMatch(/^Hors ligne/);

    await openList({ kind: 'all' });
    expect(page().getByText(/^Hors ligne/)).toBeVisible();
  });

  test('its drawings are hidden from VoiceOver and take no touch', async () => {
    await showPage();

    for (const testID of ['category-fill', 'category-curves', 'header-strip', 'ink-line']) {
      expect(page().queryByTestId(testID)).toBeNull();
      expect(drawn(testID).props.pointerEvents).toBe('none');
    }
    // The native screen looks for its list first: the strip comes after it.
    const ids = page()
      .getAllByTestId(/^(library-list|header-strip)$/, hidden)
      .map(({ props }) => props.testID);
    expect(ids).toEqual(['library-list', 'header-strip']);
  });

  test('the wheel of the pull is readable on it, and not under it', async () => {
    for (const [colour, on] of [
      [ORANGE, WHITE],
      [OCHRE, INK],
    ] as const) {
      await showPage(aRoot(colour));

      const wheel = page().getByTestId('library-list').props.refreshControl;
      expect(wheel.props).toMatchObject({ tintColor: on, refreshing: false });
      expect(styleOf(wheel).zIndex).toBe(1);
    }

    await openList({ kind: 'all' });
    expect(page().getByTestId('library-list').props.refreshControl.props.tintColor).toBeUndefined();
  });

  test('what is typed in the search is written as the title is', async () => {
    await showPage(aRoot(OCHRE));
    expect(searchBarProps()).toMatchObject({ textColor: INK, tintColor: INK });

    await openList({ kind: 'all' });
    expect(searchBarProps().textColor).toBeUndefined();
    expect(searchBarProps().tintColor).toBeUndefined();
  });
});

describe("The header of a category's page moves with the scroll", () => {
  const curves = () => within(header()).getByTestId('ink-pattern-glide', hidden);
  /** How far the curves are below their place. */
  const glide = () => Number(drawnStyle(curves()).transform?.[0]?.translateY);
  /** From the top of the page, as iOS counts it: from under the bar. */
  const scrollBy = (distance: number) => scrollNative(distance - phone.unfolded);
  /** What each digit of the number shows, between two while it turns. */
  const digits = () =>
    within(header())
      .getAllByTestId('odometer-strip', hidden)
      .map((strip) => {
        const [step] = drawnStyle(strip).transform as unknown as [{ translateY: string }];
        return Math.abs(parseFloat(step.translateY)) / 10;
      });
  const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  test('The curves of the header leave slower than it', async () => {
    await showPage();
    expect(glide()).toBe(0);

    await scrollBy(100);
    expect(glide()).toBeCloseTo(30);
    // Out of sight, under the bar and above the window: they stop.
    await scrollBy(phone.unfolded + HEAD);
    const out = glide();
    expect(out).toBeCloseTo(0.3 * (phone.unfolded + HEAD));
    await scrollBy(2_000);
    expect(glide()).toBe(out);

    await scrollBy(-80);
    expect(glide()).toBe(0);
  });

  // Eight categories, whose drawings hang at other heights, on the smallest and the largest iPhone. One
  // test each, as each starts the app: a loop of them may run out of time on a slow runner.
  const PHONES = [
    [320, 568, 180],
    [440, 956, 200],
  ] as const;
  test.each(
    PHONES.flatMap((size) => Array.from({ length: 8 }, (_, id) => [id + 1, ...size] as const)),
  )(
    'The curves cover the header all along: category %d, %d × %d points',
    async (id, width, height, unfolded) => {
      // The highest header: a long path, then its subcategories.
      const highest = 300;
      phone = { ...PHONE, width, height, unfolded };
      await act(async () =>
        Dimensions.set({ window: { ...jestWindow, width, height, fontScale: 1 } }),
      );
      await showPage(aRoot(ORANGE, 'Cuisine', id));
      await layOutPage(highest);
      const image = styleOf(within(curves()).getByTestId('ink-pattern-image', hidden));
      const frame = styleOf(drawn('category-curves'));
      // In the header, from its top: the drawing hangs from the middle of its box.
      const from = Number(frame.top) + 540 / 2 + Number(image.marginTop);
      for (let distance = 0; distance <= unfolded + highest; distance += 60) {
        await scrollBy(distance);
        // What is seen of the header begins at the top of the window.
        const seen = distance - unfolded;
        expect(Math.max(from, Number(frame.top)) + glide()).toBeLessThanOrEqual(
          Math.max(seen, Number(frame.top)),
        );
        expect(from + Number(image.height) + glide()).toBeGreaterThanOrEqual(highest);
      }
    },
  );

  test('The number of a page rolls', async () => {
    const [TECH, SUB] = [aCategory(9, 'Tech'), aCategory(1, 'Dev', { parent_id: 9 })];
    await renderApp({
      content: {
        categories: [TECH, SUB],
        items: Array.from({ length: 12 }, (_, i) => anItem({ category_id: i < 3 ? 1 : 9 })),
      },
    });
    await pressTab('library');

    await press(list().getByRole('button', { name: /^Tech, / }));
    await press(list().getByRole('button', { name: /^Tout Tech, / }));
    expect(topTitle('library')).toBe('Tech');
    expect(within(header()).getByLabelText('12 éléments')).toBeVisible();
    const started = digits();
    expect(started[0]).toBeLessThan(1);
    expect(started[1]).toBeLessThan(2);
    await pass(1_500);
    expect(digits()).toEqual([1, 2]);

    await press(within(header()).getByRole('button', { name: /^Dev, / }));
    expect(within(header()).getByLabelText('3 éléments')).toBeVisible();
    await pass(60);
    const [units] = digits();
    expect(units).toBeGreaterThan(2);
    expect(units).toBeLessThan(3);
    await pass(1_000);
    expect(digits()).toEqual([3]);
  });

  test('The header is still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showPage();
    expect(digits()).toEqual([1]);

    await scrollBy(100);
    expect(glide()).toBe(0);
  });
});

describe('The bar is readable on the header and past it', () => {
  test('The buttons of the bar are readable on the header and past it', async () => {
    await showPage();
    expect(bar()).toEqual(onHeader(WHITE));

    await restAt(PASSED + 400);
    expect(bar()).toMatchObject(onPage());

    await toTop();
    expect(bar()).toEqual(onHeader(WHITE));
  });

  /**
   * All that iOS is told of the bars of the library, that of the shelves too: the name of the back button is
   * theirs. A single change, and `react-native-screens` writes the whole of one again (living-library
   * design D7).
   */
  const toldOfTheBars = () => {
    type Told = { type: string; props: unknown; children: Told[] };
    const told = (node: ReturnType<typeof header>): Told => {
      const { children: _, ...props } = node.props;
      return {
        type: node.type,
        // As React Native compares them: a function is as good as another.
        props: JSON.parse(
          JSON.stringify(props, (_key, value: unknown) =>
            typeof value === 'function' ? 'function' : value,
          ),
        ),
        children: node.children.flatMap((child) =>
          typeof child === 'string' ? [] : [told(child)],
        ),
      };
    };
    return screen
      .root!.queryAll((node) => node.type === 'RNSScreenStackHeaderConfig')
      .filter(({ props }) => ['Bibliothèque', 'Cuisine'].includes(String(props.title)))
      .map(told);
  };

  test('nothing is told to the bars between the opening of the page and its end', async () => {
    const copy = heldCopy();
    scrollNative = followNativeScroll();
    await renderApp({
      content: { categories: [aRoot(ORANGE)], items: [anItem({ category_id: 3 })] },
      openDb: copy.openDb,
    });
    await pressTab('library');
    // Known since the app started.
    await setSafeArea({ top: phone.top, bottom: 83, height: phone.height });
    copy.hold();
    await press(list().getByRole('button', { name: /^Cuisine, / }));
    expect(topTitle('library')).toBe('Cuisine');
    const opened = toldOfTheBars();
    expect(opened).toHaveLength(2);

    await layOutPage();
    expect(toldOfTheBars()).toEqual(opened);
    copy.release();
    await settle();
    expect(within(header()).getByLabelText('1 élément')).toBeVisible();
    expect(toldOfTheBars()).toEqual(opened);
    await endOpening();
    expect(toldOfTheBars()).toEqual(opened);
    await scrollNative(-phone.unfolded + 20);
    expect(toldOfTheBars()).toEqual(opened);
  });

  /** The lowest point of an icon of the bar, from the bottom of the bar: 20 points high, in 44. */
  const ICONS_END = 12;
  const past = () => drawnStyle(drawn('header-strip-page')).opacity;

  /** What the clock, the title and the icons are on, wherever the page rests: the strip alone. */
  const underTheBar = () => {
    // Nobody can stop between the two.
    expect([0, 1]).toContain(past());
    const under = styleOf(drawn(past() === 1 ? 'header-strip-ground' : 'header-strip-fill'));
    expect(Number(under.height)).toBeGreaterThanOrEqual(phone.bar - ICONS_END);
    expect(under.opacity).toBeUndefined();
    return String(under.backgroundColor);
  };
  const written = new Map(
    [WHITE, INK, IVORY].map((colour) => [processColor(colour) as unknown, colour]),
  );

  // One test by colour: all of them in one took longer than a test may on a busy machine.
  test.each(
    COLOURS.flatMap((colour) =>
      (['light', 'dark'] as const).map((scheme) => [colour, scheme] as const),
    ),
  )('The bar is readable wherever the page rests: %s, in the %s theme', async (colour, scheme) => {
    mockScheme = scheme;
    await showPage(aRoot(colour));
    const { fill } = categoryFill(colour);
    const stops = [
      ...Array.from({ length: 16 }, (_, step) => step * 40 - PHONE.unfolded - 140),
      ...[-9, -7, -1, 0, 1].map((from) => PASSED + from),
      4_000,
    ].toSorted((a, b) => a - b);

    const seen = new Set<string>();
    for (const y of [...stops, ...stops.toReversed()]) {
      await restAt(y);
      const under = underTheBar();
      seen.add(under);
      const { title, back, large, icons, clock } = bar();
      const colours = [
        String(title),
        String(back),
        // As iOS draws it, whatever our own.
        clock === 'light' ? WHITE : '#000000',
        ...icons.map((icon) => written.get(icon)!),
      ];
      for (const over of colours) {
        expect(contrast(over, under)).toBeGreaterThanOrEqual(4.5);
      }
      // The large title is under the bar, over the header, as long as it is not folded.
      if (y < -PHONE.bar) {
        expect(under).toBe(fill);
        expect(contrast(String(large), fill)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(seen).toEqual(new Set([fill, tokens.colors[scheme].background]));
  });

  test('at rest the strip is the header it is laid over, no taller than the folded bar', async () => {
    await showPage();

    const { fill } = categoryFill(ORANGE);
    expect(styleOf(drawn('header-strip-fill')).backgroundColor).toBe(fill);
    expect(styleOf(drawn('header-strip-fade')).backgroundImage).toBe(
      `linear-gradient(to bottom, ${fill}, ${fill}00)`,
    );
    const height = () =>
      ['header-strip-fill', 'header-strip-fade']
        .map((testID) => Number(styleOf(drawn(testID)).height))
        .reduce((sum, part) => sum + part);
    // Taller, it would hide the curves under the large title.
    expect(height()).toBeLessThanOrEqual(PHONE.bar + 8);

    await restAt(0);
    expect(height()).toBe(PHONE.bar);
    // While a search is typed, iOS shows a shorter bar, and the page starts right under it.
    await setHeaderHeight(100);
    expect(height()).toBe(100);
  });

  test('it turns by itself, in a moment, once the header has gone under the bar', async () => {
    await showPage();
    await restAt(PASSED - 1);
    expect(past()).toBe(0);
    expect(bar()).toEqual(onHeader(WHITE));

    // One point more, and the page stops there.
    await scrollNative(PASSED + 1, 50);
    await act(async () => jest.advanceTimersByTime(50));
    expect(bar()).toMatchObject(onPage());
    expect(past()).toBeGreaterThan(0);
    expect(past()).toBeLessThan(1);
    await act(async () => jest.advanceTimersByTime(200));
    expect(past()).toBe(1);
  });

  test('it does not flicker at the border', async () => {
    await showPage();
    await restAt(PASSED + 1);

    for (const y of [PASSED - 1, PASSED - 6, PASSED + 1, PASSED - 6]) {
      await restAt(y);
      expect(past()).toBe(1);
      expect(bar()).toMatchObject(onPage());
    }

    await restAt(PASSED - 9);
    expect(past()).toBe(0);
    expect(bar()).toEqual(onHeader(WHITE));
    await restAt(PASSED - 1);
    expect(past()).toBe(0);
  });

  test('with reduced motion it turns at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showPage();

    const seen = new Set<number | undefined>();
    for (let y = -PHONE.unfolded; y <= PASSED + 60; y += 10) {
      await scrollNative(y);
      seen.add(past());
    }

    expect([...seen]).toEqual([0, 1]);
  });

  test('nothing turns before the header is laid out', async () => {
    scrollNative = followNativeScroll();
    await renderApp({
      content: { categories: [aRoot(ORANGE)], items: [anItem({ category_id: 3 })] },
    });
    await openList(pageOf(aRoot(ORANGE)));

    await scrollNative(600);
    await settle(50);

    expect(past()).toBe(0);
    expect(bar()).toEqual(onHeader(WHITE));
  });

  test('the scroll draws nothing again, but the bar when it turns', async () => {
    await showPage();
    const curves = jest.spyOn(inkPattern, 'InkPattern');
    const items = jest.spyOn(headerIcons, 'headerIcon');
    const drawings = jest.spyOn(largeTitle, 'useBarTitles');
    // The title that folds: only the strip follows it.
    for (const height of [190, 160, PHONE.bar]) {
      await setHeaderHeight(height);
    }
    expect(drawings).not.toHaveBeenCalled();
    // Aujourd'hui, whose own bar is told its height too, draws its cards again; this page does not.
    const header = categoryPattern(aRoot(ORANGE).id).id;
    expect(curves.mock.calls.filter(([{ id }]) => id === header)).toEqual([]);
    curves.mockClear();
    items.mockClear();

    const drawnAt: number[] = [];
    for (let y = -PHONE.bar; y <= 2_000; y += 20) {
      await scrollNative(y);
      if (items.mock.calls.length > 0) {
        drawnAt.push(y);
        items.mockClear();
      }
    }

    expect(drawnAt).toHaveLength(1);
    expect(drawnAt[0]).toBeGreaterThanOrEqual(PASSED);
    expect(drawnAt[0]).toBeLessThan(PASSED + 20);
    expect(curves).not.toHaveBeenCalled();
  });

  test('the status bar is the one of the theme on the next screen, and of the header on the way back', async () => {
    await showPage();
    expect(statusBar()).toBe('light');

    await press(page().getByRole('button', { name: /^Tarte tatin/ }));
    await settle();
    expect(statusBar()).toBe('dark');

    await goBack();
    await settle();
    expect(statusBar()).toBe('light');
    await pressTab('today');
    await settle();
    expect(statusBar()).toBe('dark');
  });
});

describe('The subcategories are in the header', () => {
  const DEV = (colour: string) => aCategory(1, 'Dev', { color: colour, display_color: colour });
  const subs = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      aCategory(10 + i, `Sous-catégorie ${i + 1}`, { parent_id: 1, position: i }),
    );
  const content = (colour: string, count = 2) => ({
    content: {
      categories: [DEV(colour), ...subs(count)],
      items: [
        anItem({ title: 'Go', category_id: 1 }),
        anItem({ title: 'Records', category_id: 10 }),
      ],
    },
  });
  const chips = () =>
    page()
      .getAllByTestId('subcategory')
      .map((chip) => {
        const pill = styleOf(within(chip).getByTestId('chip-pill'));
        const [text] = allTexts(chip);
        return {
          chosen: chip.props.accessibilityState.selected as boolean,
          fill: pill.backgroundColor,
          border: pill.borderColor,
          text: String(styleOf(text!).color),
        };
      });

  test.each(COLOURS)('The subcategories are readable on the header: %s', async (colour) => {
    await showPage(DEV(colour), content(colour));
    await press(page().getByRole('button', { name: /^Sous-catégorie 1, / }));
    expect(listedTitles()).toEqual(['Records']);

    const { fill, on } = categoryFill(colour);
    expect(within(header()).getAllByTestId('subcategory')).toHaveLength(3);
    const outlined = { chosen: false, fill: 'transparent', border: on, text: on };
    expect(chips()).toEqual([
      outlined,
      { chosen: true, fill: on, border: on, text: fill },
      outlined,
    ]);
    expect(contrast(fill, on)).toBeGreaterThanOrEqual(4.5);
  });

  test('At the accessibility sizes the subcategories are under the header', async () => {
    await setFontScale(2);
    await showPage(DEV(ORANGE), content(ORANGE, 12));

    expect(within(header()).queryByTestId('ink-pattern', hidden)).toBeNull();
    expect(within(header()).getByLabelText('2 éléments')).toBeVisible();
    expect(within(header()).queryAllByTestId('subcategory')).toEqual([]);
    expect(within(header()).getByTestId('ink-line', hidden)).toBeTruthy();
    const order = page()
      .getAllByTestId(/^(category-header|subcategories)$/)
      .map(({ props }) => props.testID);
    expect(order).toEqual(['category-header', 'subcategories']);
    expect(styleOf(page().getByTestId('subcategories'))).toMatchObject({ flexWrap: 'wrap' });

    const { accent, border, surface, text } = tokens.colors.light;
    const [all, ...others] = chips();
    expect(all).toMatchObject({ chosen: true, fill: accent });
    expect(others).toHaveLength(12);
    for (const chip of others) {
      expect(chip).toEqual({ chosen: false, fill: surface, border, text });
    }
  });
});
