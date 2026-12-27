// Going to a period of « Plonger », and at the accessibility text sizes (dive delta, design D5, D6,
// D8), on the app's real routes, with the real engine of Reanimated for what follows the scroll.
import { AccessibilityInfo } from 'react-native';

import { followNativeScroll } from '@/testing/nativeScroll';
import '@/ui/motion/scroll';

import './SurfaceButton';
import './useCrossedStop';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act, fireEvent } from 'expo-router/testing-library';
import { aCover, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  inTop,
  press,
  scrollCommands,
  settle,
  styleOf,
  topBar,
  topBarItems,
  topMenu,
  topTitle,
  within,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  BAR,
  captured,
  cardNamed,
  diveList,
  drawnStops,
  layOutDive,
  layOutFreely,
  scrollDive,
  setWindow,
  showDive,
  stopNamed,
  WINDOW,
} from './__fixtures__/dive';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const page = () => inTop('library');
/** A stop of one item, at the usual text size: 92, 188 and 24 points. */
const STOP = 304;
const TITLE_GONE = 24 + 30;

let scrollNative: (y: number, ms?: number) => Promise<void>;

/** One item each month, from the one of `now` back, titled by its place: « Mois 1 » is the latest. */
const monthly = (count: number, overrides: Partial<Item> = {}): Item[] =>
  Array.from({ length: count }, (_, n) =>
    captured(new Date(2026, 11 - n, 10, 12).toISOString(), {
      title: `Mois ${n + 1}`,
      ...overrides,
    }),
  );

const show = async (items: Item[], size: Parameters<typeof showDive>[1] = {}) => {
  scrollNative = followNativeScroll();
  return showDive({ content: { items } }, size);
};

/** Scrolls as iOS does: what follows it on the UI thread, then the list. */
const scrollTo = async (y: number) => {
  await scrollNative(y);
  await scrollDive(y);
};

const choose = (title: string) => press(page().getByRole('button', { name: title }));

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setWindow();
  await tearDown();
});

describe('A period is one choice away', () => {
  test('The menu names only what there is', async () => {
    await show([
      captured('2026-12-15T10:00:00'),
      captured('2026-10-05T10:00:00'),
      captured('2025-05-05T10:00:00'),
    ]);

    expect(topMenu('library')).toEqual([
      'La surface',
      'Cette semaine',
      'Octobre',
      ['2025', ['Mai 2025']],
    ]);
    expect(topBarItems('library')).toEqual([
      expect.objectContaining({ accessibilityLabel: 'Périodes', sfSymbolName: 'calendar' }),
    ]);
  });

  test('its lines are those of the stops, newest first, a submenu by earlier year', async () => {
    await show(monthly(26));

    const menu = topMenu('library');
    expect(menu.slice(0, 3)).toEqual(['La surface', 'Plus tôt en décembre', 'Novembre']);
    expect(menu).toHaveLength(1 + 12 + 2);
    expect(menu.slice(-2)).toEqual([
      ['2025', expect.arrayContaining(['Décembre 2025', 'Janvier 2025'])],
      ['2024', ['Décembre 2024', 'Novembre 2024']],
    ]);
  });

  test('A month of another year is reached from the menu', async () => {
    await show(monthly(36));

    await choose('Mars 2024');

    // From December 2026 to March 2024, 33 stops are above it: none of them is crossed.
    expect(scrollCommands()).toEqual([{ y: 33 * STOP, animated: false }]);
    await scrollTo(33 * STOP);
    expect(drawnStops()).toContainEqual({
      heading: 'Mars 2024, 1 élément',
      cards: [expect.stringMatching(/^Mois 34, /)],
      more: null,
    });
  });

  test('one in sight is scrolled to, at once with reduced motion', async () => {
    await show(monthly(3));
    await choose('Octobre');
    expect(scrollCommands()).toEqual([{ y: 2 * STOP, animated: true }]);
    await tearDown();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show(monthly(3));

    await choose('Octobre');

    expect(scrollCommands()).toEqual([{ y: 2 * STOP, animated: false }]);
  });

  test('back to the surface at once with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await show(monthly(12));
    await scrollTo(12 * STOP);

    await press(page().getByRole('button', { name: 'Remonter à la surface' }));
    await choose('La surface');

    expect(scrollCommands()).toEqual(Array(2).fill({ y: 0, animated: false }));
  });

  test('Back to the surface', async () => {
    await show(monthly(12));
    const bottom = 12 * STOP;
    await scrollTo(bottom);

    await press(page().getByRole('button', { name: 'Remonter à la surface' }));
    expect(scrollCommands()).toEqual([{ y: 0, animated: false }]);

    await scrollTo(bottom);
    await choose('La surface');
    expect(scrollCommands()).toEqual([{ y: 0, animated: false }]);

    await scrollTo(0);
    expect(drawnStops()[0]?.heading).toBe('Plus tôt en décembre, 1 élément');
    expect(topTitle('library')).toBe('Plonger');
  });
});

describe('The bar says where one is', () => {
  test('The bar names the period being crossed', async () => {
    await show([captured('2026-12-15T10:00:00'), captured('2026-11-05T10:00:00')]);
    expect(topTitle('library')).toBe('Plonger');

    await scrollTo(TITLE_GONE - 1);
    expect(topTitle('library')).toBe('Plonger');
    await scrollTo(TITLE_GONE);
    expect(topTitle('library')).toBe('Cette semaine');

    // The next ones as soon as they reach the bar: nothing of the one before is left under it.
    await scrollTo(STOP - 2);
    expect(topTitle('library')).toBe('Cette semaine');
    await scrollTo(STOP);
    expect(topTitle('library')).toBe('Novembre');

    await scrollTo(0);
    expect(topTitle('library')).toBe('Plonger');
  });

  test('The bar names the period that a jump brings under it', async () => {
    await show(monthly(12));
    /** Chooses a period, and stops where iOS may: on the pixel before, a third of a point short. */
    const jumpTo = async (title: string) => {
      await choose(title);
      const [{ y }] = scrollCommands() as [{ y: number }];
      await scrollTo(y - 1 / 3);
      return topTitle('library');
    };

    // From above, far then near, then from below, near then far.
    expect(await jumpTo('Avril')).toBe('Avril');
    expect(await jumpTo('Mars')).toBe('Mars');
    expect(await jumpTo('Avril')).toBe('Avril');
    await scrollTo(100_000);
    expect(topTitle('library')).toBe('Janvier');
    expect(await jumpTo('Mars')).toBe('Mars');
  });

  test.each([
    ['the title of the first stop', TITLE_GONE, 'Plonger', 'Cette semaine'],
    ['the top of the next one', STOP - 1, 'Cette semaine', 'Novembre'],
  ])('a finger that trembles on %s does not change it at each step', async (...given) => {
    const [, at, before, after] = given;
    await show([captured('2026-12-15T10:00:00'), captured('2026-11-05T10:00:00')]);
    const seen: unknown[] = [];
    for (const y of [at - 1, at, at - 1, at, at - 7, at - 9]) {
      await scrollTo(y);
      seen.push(topTitle('library'));
    }
    expect(seen).toEqual([before, ...Array<string>(4).fill(after), before]);
  });

  test('it is written in ivory, with the menu, from the surface to the bottom', async () => {
    await show(monthly(4));
    const ivory = tokens.colors.dark.text;

    for (const y of [0, STOP, 4 * STOP]) {
      await scrollTo(y);
      expect(topBar('library')).toMatchObject({ titleColor: ivory, translucent: true });
      expect(topBarItems('library')[0]?.tintColor).toEqual(expect.anything());
    }
  });
});

describe('Plonger is a plain list for large texts', () => {
  const LARGE = { fontScale: 2 };

  test('At an accessibility size nothing is cut', async () => {
    const title = 'Un titre très long '.repeat(7).slice(0, 120).trim();
    await show([captured('2026-12-15T10:00:00', { title, cover: aCover('C1') })], LARGE);

    const card = cardNamed(title);
    const written = within(card).getByText(title);
    expect(written.props.numberOfLines).toBeUndefined();
    expect(within(card).queryByTestId('cover-image', hidden)).toBeNull();
    expect(styleOf(card).height).toBeUndefined();
    expect(styleOf(card).width).toBeUndefined();
    // Neither fixed heights, nor anything cut by its frame.
    for (const id of ['dive-stop', 'dive-bottom']) {
      expect(styleOf(page().getByTestId(id)).height).toBeUndefined();
    }
  });

  test('the bar keeps its title, and its menu', async () => {
    await show(monthly(3), LARGE);

    await scrollTo(2_000);

    expect(topTitle('library')).toBe('Plonger');
    expect(topMenu('library')).toEqual([
      'La surface',
      'Plus tôt en décembre',
      'Novembre',
      'Octobre',
    ]);
  });

  test('The menu reaches a period at an accessibility size', async () => {
    await show(monthly(24), LARGE);
    // Every stop has a height of its own, the oldest far from the average.
    const heightOf = (heading: string) => 380 + 45 * (heading.length % 7);
    await layOutFreely(heightOf);

    await choose('Janvier 2025');
    const { titles } = await layOutFreely(heightOf);

    expect(titles['Janvier 2025']).toBeCloseTo(BAR, 0);
    expect(stopNamed('Janvier 2025').getByRole('button')).toBeVisible();

    await choose('La surface');
    expect((await layOutFreely(heightOf)).y).toBe(0);
  });

  test('the oldest period is reached with little under it', async () => {
    await show(monthly(24), LARGE);
    const heightOf = () => 300;
    await layOutFreely(heightOf);

    await choose('Janvier 2025');

    expect((await layOutFreely(heightOf)).titles['Janvier 2025']).toBeCloseTo(BAR, 0);
    expect(WINDOW.height).toBeGreaterThan(300 + BAR);
  });

  describe('a stop reached is held at its place while iOS lays out what is around it', () => {
    /** What iOS says after a layout of its own, and what the list then asks to scroll to. */
    const laidOutAgain = async (height: number) => {
      await act(async () => diveList().props.onContentSizeChange(WINDOW.width, height));
      return scrollCommands();
    };

    beforeEach(async () => {
      await show(monthly(24), LARGE);
      await layOutFreely(() => 300);
      await choose('Janvier 2025');
      await layOutFreely(() => 300);
      expect(await laidOutAgain(9_000)).toEqual([expect.objectContaining({ animated: false })]);
    });

    test('until a finger takes the screen', async () => {
      await fireEvent(diveList(), 'scrollBeginDrag', { nativeEvent: {} });

      expect(await laidOutAgain(9_100)).toEqual([]);
    });

    test('until nothing has moved for a second', async () => {
      await settle(900);
      // Each layout gives it another second.
      expect(await laidOutAgain(9_100)).toHaveLength(1);
      await settle(900);
      expect(await laidOutAgain(9_200)).toHaveLength(1);

      await settle(1_100);
      expect(await laidOutAgain(9_300)).toEqual([]);
      expect(await laidOutAgain(9_400)).toEqual([]);
    });
  });

  test('a standard size taken while the screen is open gives back what is known in advance', async () => {
    await show(monthly(12), LARGE);
    await layOutFreely(() => 500);
    await scrollTo(2_000);

    await setWindow({ width: WINDOW.width, fontScale: 1 });
    await settle();
    // Another list, at its top, under the water of the surface.
    expect(topTitle('library')).toBe('Plonger');
    await layOutDive();
    scrollCommands();

    await choose('Octobre');
    expect(scrollCommands()).toEqual([{ y: 2 * STOP, animated: true }]);
  });
});
