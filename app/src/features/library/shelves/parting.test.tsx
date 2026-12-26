// The neighbours of a tile make room as its page grows from it, and come back with the shelves
// (library-shelves, cards-that-open design D6), on the app's real routes, with the real engine of
// Reanimated. Which way each one goes: `ui/motion/parting.test.ts`.
import { AccessibilityInfo } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import '@/ui/motion/Parted';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act, within } from 'expo-router/testing-library';
import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import { aCategory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  callOffReturn,
  coveredScreen,
  endOpening,
  endReturn,
  goBack,
  grownScreens,
  inTab,
  openList,
  press,
  pressTab,
  renderApp,
  settle,
  startReturn,
  topTitle,
  type App,
} from '@/testing/renderApp';

jest.unmock('react-native-reanimated');

type LinkProps = { onPress: (event: unknown) => void };

/** Whether a link that is touched opens its screen. */
const mockLinks = { open: true };
jest.mock('expo-router/build/link/useLinkToPathProps', () => {
  const actual = jest.requireActual<{ default: (props: object) => LinkProps }>(
    'expo-router/build/link/useLinkToPathProps',
  );
  return {
    __esModule: true,
    default: function useLink(props: object): LinkProps {
      const link = actual.default(props);
      return {
        ...link,
        onPress: (event) => (mockLinks.open ? link.onPress(event) : undefined),
      };
    },
  };
});

const hidden = { includeHiddenElements: true };
type Host = ReturnType<ReturnType<typeof inTab>['getByTestId']>;

/** Under a page, the shelves are hidden from VoiceOver, and so from the queries. */
const shelves = () => within(inTab('library').getAllByTestId('library-list', hidden)[0]!);
const tile = (name: string) =>
  shelves().getByRole('button', { name: new RegExp(`^${name}, `), ...hidden });
const all = (testID: string) => shelves().queryAllByTestId(testID, hidden);

/** How far a view is from its place, and how much of it is seen. */
function awayOf(host: Host) {
  const { opacity, transform } = drawnStyle(host);
  const { translateX: x, translateY: y } = Object.assign({}, ...(transform ?? [])) as Record<
    string,
    number
  >;
  // Reanimated ends a way up at -0.
  return { x: x! + 0, y: y! + 0, opacity };
}
const HOME = { x: 0, y: 0, opacity: 1 };

/** Where everything that can make room is: the lines, their tiles, and what they unfold. */
const places = () => ({
  lines: all('tile-line').map(awayOf),
  tiles: all('tile-place').map(awayOf),
  panels: all('tile-panel').map(awayOf),
});
const expectAtHome = (lineCount = 3, tileCount = 6) => {
  const { lines, tiles, panels } = places();
  expect([lines.length, tiles.length]).toEqual([lineCount, tileCount]);
  const all = [...lines, ...tiles, ...panels];
  expect(all).toEqual(all.map(() => HOME));
};

/** Three lines of two tiles; « Tech », on the first one, has something under it. */
const NAMES = ['Tech', 'Maison', 'Cuisine', 'Voyages', 'Santé', 'Jardin'];
async function showShelves(): Promise<App> {
  const app = await renderApp({
    content: {
      categories: [
        ...NAMES.map((name, index) => aCategory(index + 1, name, { position: index })),
        aCategory(9, 'Dev', { parent_id: 1 }),
      ],
    },
  });
  await pressTab('library');
  expect(all('tile-line')).toHaveLength(3);
  expectAtHome();
  return app;
}

/** The names of the tiles, line by line. */
const namesByLine = () =>
  all('tile-line').map((line) =>
    within(line)
      .getAllByTestId('category', hidden)
      .map((shown) => String(shown.props.accessibilityLabel).split(', ')[0]),
  );

/** Touches a tile until its page covers the shelves. */
async function open(name: string): Promise<void> {
  await press(tile(name));
  await settle();
  await endOpening();
}

beforeEach(async () => {
  mockLinks.open = true;
  resetReducedMotion();
  // The roots are tiles at the standard text sizes only, two a line on this iPhone.
  await setPhone(402);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('The neighbours of a tile make room', () => {
  test('The neighbours part as a tile opens', async () => {
    const app = await showShelves();

    await press(tile('Cuisine'));

    expect(app.pathname()).toBe('/list');
    // On their way, each to its side, without waiting for iOS.
    const [above, touched, below] = places().lines;
    expect(above!.y).toBeLessThan(0);
    expect(below!.y).toBeGreaterThan(0);
    expect(above!.opacity).toBeLessThan(1);
    expect(above!.opacity).toBeGreaterThan(0.25);
    expect(touched).toEqual(HOME);

    await settle(460);
    expect(places()).toEqual({
      lines: [{ x: 0, y: -34, opacity: 0.25 }, HOME, { x: 0, y: 34, opacity: 0.25 }],
      // The tile beside goes to the right; the one touched keeps its place, where iOS goes back.
      tiles: [HOME, HOME, HOME, { x: 28, y: 0, opacity: 0.25 }, HOME, HOME],
      panels: [],
    });
  });

  test('what is unfolded goes with its line, and down from under the line touched', async () => {
    await showShelves();
    await press(tile('Tech'));
    expectAtHome();

    // Beside the one that is unfolded: its panel is right under the line touched.
    await press(tile('Maison'));
    await settle(460);

    const { lines, tiles, panels } = places();
    expect(lines[0]).toEqual(HOME);
    expect(tiles.slice(0, 2)).toEqual([{ x: -28, y: 0, opacity: 0.25 }, HOME]);
    expect(panels).toEqual([{ x: 0, y: 34, opacity: 0.25 }]);
  });

  test('The neighbours come back with the shelves', async () => {
    await showShelves();
    await open('Cuisine');
    expect(places().lines[0]).toEqual({ x: 0, y: -34, opacity: 0.25 });

    await startReturn();
    const [above] = places().lines;
    expect(above!.y).toBeGreaterThan(-34);
    expect(above!.y).toBeLessThan(0);
    await settle(460);
    // Before iOS has told that the return is over.
    expectAtHome();

    // Called off, they are at rest under the page, and so are they once it is closed for good.
    await callOffReturn();
    expectAtHome();
    await startReturn();
    await endReturn();
    expectAtHome();
  });

  test('the opening, as iOS tells it, brings none of them back', async () => {
    await showShelves();
    await press(tile('Cuisine'));
    const { below } = coveredScreen();

    await act(async () => below.props.onWillDisappear({ nativeEvent: {} }));
    await settle(460);

    expect(places().lines[0]).toEqual({ x: 0, y: -34, opacity: 0.25 });
  });

  describe('The tile touched is followed while its page is open', () => {
    const AWAY = { up: -34, down: 34, further: 25.5 };
    const line = (y: number) => ({ x: 0, y, opacity: 0.25 });
    const beside = (x: number) => ({ x, y: 0, opacity: 0.25 });

    test('The tile touched keeps its place when a sync puts another one before it', async () => {
      const app = await showShelves();
      await open('Cuisine');

      await app.syncs({ categories: [aCategory(10, 'Bricolage', { position: 1 })] });
      expect(namesByLine()).toEqual([
        ['Tech', 'Bricolage'],
        ['Maison', 'Cuisine'],
        ['Voyages', 'Santé'],
        ['Jardin'],
      ]);

      // On the right of its line now: at its place, where iOS takes its page back.
      expect(places()).toEqual({
        lines: [line(AWAY.up), HOME, line(AWAY.down), line(AWAY.further)],
        tiles: [HOME, HOME, beside(-28), HOME, HOME, HOME, HOME],
        panels: [],
      });
      await startReturn();
      await settle(460);
      expectAtHome(4, 7);
    });

    test('a sync puts it on another line', async () => {
      const app = await showShelves();
      await open('Cuisine');

      await app.syncs({ deletedCategories: [1, 9, 2] });
      expect(namesByLine()).toEqual([
        ['Cuisine', 'Voyages'],
        ['Santé', 'Jardin'],
      ]);

      expect(places()).toEqual({
        lines: [HOME, line(AWAY.down)],
        tiles: [HOME, beside(28), HOME, HOME],
        panels: [],
      });
    });

    test('a sync takes it away: nothing stays apart', async () => {
      const app = await showShelves();
      await open('Cuisine');

      await app.syncs({ deletedCategories: [3] });
      expect(namesByLine()).toEqual([['Tech', 'Maison'], ['Voyages', 'Santé'], ['Jardin']]);

      expectAtHome(3, 5);
      await goBack();
      expectAtHome(3, 5);
    });
  });

  describe('The neighbours are never left apart', () => {
    test('a tile whose page does not open', async () => {
      const app = await showShelves();
      mockLinks.open = false;
      await press(tile('Cuisine'));
      expect(app.pathname()).toBe('/library');
      await settle(460);
      expect(places().lines[0]).toEqual({ x: 0, y: -34, opacity: 0.25 });

      await settle(1_000);

      expectAtHome();
    });

    test('a page left without iOS telling of any movement', async () => {
      const app = await showShelves();
      await press(tile('Cuisine'));
      await settle(5_000);
      expect(places().lines[0]).toEqual({ x: 0, y: -34, opacity: 0.25 });

      await goBack();
      expect(app.pathname()).toBe('/library');
      // By the same movement, never at once.
      expect(places().lines[0]!.y).toBeLessThan(0);
      await settle(460);

      expectAtHome();
    });

    test('a page taken away while the other tab is shown', async () => {
      const app = await showShelves();
      await open('Cuisine');
      await pressTab('today');
      await settle();

      // « Tout voir » of Aujourd'hui: another list takes its place over the shelves.
      await openList({ kind: 'toRead' });
      expect(topTitle('library')).toBe('À lire');
      await goBack();
      await settle(460);

      expect(app.pathname()).toBe('/library');
      expectAtHome();
    });
  });

  test('a return that iOS tells late leaves the neighbours of the next tile apart', async () => {
    await showShelves();
    await open('Cuisine');
    const { below } = coveredScreen();
    await startReturn();
    await goBack();

    await press(tile('Santé'));
    await act(async () => below.props.onAppear({ nativeEvent: {} }));
    await settle(460);

    expect(places().lines).toEqual([
      { x: 0, y: -25.5, opacity: 0.25 },
      { x: 0, y: -34, opacity: 0.25 },
      HOME,
    ]);
  });

  test('a touch that is kept opens by a push, and moves no neighbour', async () => {
    const app = await showShelves();
    await open('Cuisine');
    await startReturn();
    await settle(460);

    await press(tile('Santé'));
    await endReturn();
    expect(app.pathname()).toBe('/list');
    expect(grownScreens()).toEqual(['/list']);

    expectAtHome();
    await settle(460);
    expectAtHome();
  });

  test('A tile that unfolds moves no neighbour', async () => {
    await showShelves();

    for (const unfolded of [true, false]) {
      await press(tile('Tech'));
      expect(tile('Tech').props.accessibilityState).toEqual({ expanded: unfolded });
      expectAtHome();
      await settle(460);
      expectAtHome();
    }
  });

  test('reduced motion turned on while a page is open brings them back at once', async () => {
    await showShelves();
    await open('Cuisine');
    await settle(460);

    await act(async () =>
      jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
        if (type === 'reduceMotionChanged') {
          (listener as (reduced: boolean) => void)(true);
        }
      }),
    );

    expectAtHome();
    await startReturn();
    expectAtHome();
  });

  test('The neighbours stay still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app = await showShelves();

    await press(tile('Cuisine'));

    expect(app.pathname()).toBe('/list');
    expectAtHome();
    await settle(460);
    expectAtHome();
  });
});
