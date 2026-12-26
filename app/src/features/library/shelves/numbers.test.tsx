// The numbers of the tiles that roll (living-library design D1), on the app's real routes, with the real
// engine of Reanimated. How one rolls: `ui/motion/Odometer.test.tsx`.
import { AccessibilityInfo } from 'react-native';

import { drawnStyle, resetReducedMotion } from '@/testing/motion';
import '@/ui/motion/Odometer';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act, within } from 'expo-router/testing-library';
import { setFontScale, setPhone } from '@/features/library/__fixtures__/entries';
import { heldCopy } from '@/features/library/__fixtures__/heldCopy';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  goBack,
  inTab,
  openList,
  pressTab,
  renderApp,
  settle,
  typeSearch,
} from '@/testing/renderApp';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const CUISINE = aCategory(3, 'Cuisine', { position: 0 });
const MAISON = aCategory(5, 'Maison', { position: 1 });
const items = (count: number, overrides: Partial<Item>) =>
  Array.from({ length: count }, () => anItem(overrides));
const content = () => ({
  categories: [CUISINE, MAISON],
  items: [...items(12, { category_id: 3 }), ...items(3, { category_id: 5 })],
});

const shelves = () => within(inTab('library').getAllByTestId('library-list', hidden)[0]!);
const tile = (name: string) =>
  shelves().getByRole('button', { name: new RegExp(`^${name}, `), ...hidden });
/** The tiles, as VoiceOver reads them. */
const tiles = () =>
  shelves()
    .queryAllByTestId('category', hidden)
    .map((shown) => String(shown.props.accessibilityLabel));
/** What each digit of the number of a tile shows, between two while it turns. */
const digitsOf = (name: string) =>
  within(tile(name))
    .getAllByTestId('odometer-strip', hidden)
    .map((strip) => {
      const [step] = drawnStyle(strip).transform as unknown as [{ translateY: string }];
      return Math.abs(parseFloat(step.translateY)) / 10;
    });
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(async () => {
  resetReducedMotion();
  await setPhone(402);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

describe('The numbers of the tiles roll', () => {
  test('The numbers roll when the tiles first come', async () => {
    await renderApp({ content: content() });
    // The library is drawn since the app started, behind Aujourd'hui, but reads nothing there.
    await pass(5_000);
    expect(tiles()).toEqual([]);

    await pressTab('library');
    expect(tiles()).toEqual(['Cuisine, 12 éléments', 'Maison, 3 éléments']);
    const seen: number[][] = [];
    for (let ms = 0; ms < 1_200; ms += 20) {
      seen.push([digitsOf('Cuisine')[0]!, digitsOf('Maison')[0]!]);
      await pass(20);
    }
    const starts = [0, 1].map((column) => seen.findIndex((digits) => digits[column]! > 0));
    expect(starts[0]).toBeGreaterThan(-1);
    // 70 ms after the one before.
    expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(2);
    expect([digitsOf('Cuisine'), digitsOf('Maison')]).toEqual([[1, 2], [3]]);
  });

  test('The numbers roll when the copy answers late', async () => {
    const copy = heldCopy();
    copy.hold();
    await renderApp({ content: content(), openDb: copy.openDb });
    await pressTab('library');
    await pass(2_000);
    expect(tiles()).toEqual([]);

    copy.release();
    await act(async () => jest.advanceTimersByTimeAsync(0));
    const early = digitsOf('Cuisine');
    expect(early[0]).toBeLessThan(1);
    expect(early[1]).toBeLessThan(2);
    await pass(1_200);
    expect([digitsOf('Cuisine'), digitsOf('Maison')]).toEqual([[1, 2], [3]]);
  });

  test('The numbers are there when the shelves come back', async () => {
    await renderApp({ content: content() });
    await pressTab('library');
    await pass(1_500);

    await typeSearch('tarte');
    await settle();
    await typeSearch('');
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(digitsOf('Cuisine')).toEqual([1, 2]);

    // Nor from another screen, nor from another tab.
    await openList({ kind: 'all' });
    await goBack();
    expect(digitsOf('Cuisine')).toEqual([1, 2]);
    await pressTab('today');
    await pressTab('library');
    expect(digitsOf('Cuisine')).toEqual([1, 2]);
  });

  test('A number rolls when a sync changes it', async () => {
    const app = await renderApp({ content: content() });
    await pressTab('library');
    await pass(1_500);

    const seen = new Set<string>();
    const syncing = app.syncs({ items: items(1, { category_id: 3 }) });
    await syncing;
    for (let ms = 0; ms < 1_200; ms += 40) {
      const [tens, units] = digitsOf('Cuisine');
      expect(tens).toBe(1);
      seen.add(units!.toFixed(1));
      await pass(40);
    }
    expect(digitsOf('Cuisine')).toEqual([1, 3]);
    expect(digitsOf('Maison')).toEqual([3]);
    expect(tile('Cuisine').props.accessibilityLabel).toBe('Cuisine, 13 éléments');
    // Between 2 and 3 on its way.
    expect([...seen].some((units) => Number(units) > 2 && Number(units) < 3)).toBe(true);
  });

  test('with reduced motion they are there at once', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await renderApp({ content: content() });
    await pressTab('library');
    expect([digitsOf('Cuisine'), digitsOf('Maison')]).toEqual([[1, 2], [3]]);
  });
});
