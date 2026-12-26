// The curves of the tiles follow the scroll of the shelves (library-tiles design D3 and D5, living-library
// design D3), on the app's real routes, with the real engine of Reanimated for what follows the scroll.
import { AccessibilityInfo, Dimensions } from 'react-native';

import { drawnStyle } from '@/testing/motion';
import { followNativeScroll } from '@/testing/nativeScroll';
import * as inkPattern from '@/ui/art/InkPattern';
import '@/ui/motion/scroll';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { aCategory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  inLibraryList,
  pressTab,
  renderApp,
  setHeaderHeight,
  settle,
  styleOf,
  within,
} from '@/testing/renderApp';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const jestWindow = Dimensions.get('window');
const HEADER = 200;
/** Where iOS lays things out: the lists above, the heading, then a line every 144 points. */
const SECTION = 260;
const HEADING = 48;
const LINE = 132;
const lineAt = (index: number) => SECTION + HEADING + index * (LINE + 12);

let scrollNative: (y: number, ms?: number) => Promise<void>;

const phone = (width: number, height: number) =>
  act(async () => Dimensions.set({ window: { ...jestWindow, width, height, fontScale: 1 } }));

const layOut = (element: Parameters<typeof fireEvent>[0], y: number, height: number) =>
  fireEvent(element, 'layout', { nativeEvent: { layout: { x: 0, y, width: 370, height } } });

/** Forty roots, laid out as iOS would, the shelves at their top under a bar 200 points high. */
async function showShelves({ width = 402, height = 874, tile = LINE } = {}) {
  await phone(width, height);
  scrollNative = followNativeScroll();
  await renderApp({
    content: {
      categories: Array.from({ length: 40 }, (_, i) =>
        aCategory(i + 1, `Racine ${i + 1}`, { position: i }),
      ),
    },
  });
  await pressTab('library');
  await setHeaderHeight(HEADER);
  await layOut(shelves().getByTestId('tiles-section'), SECTION, 4000);
  await layOut(shelves().getByTestId('tile-lines'), HEADING, 4000);
  for (const [index, shown] of shelves().getAllByTestId('tile-line').entries()) {
    await layOut(shown, index * (tile + 12), tile);
  }
  await settle(50);
}

const shelves = () => inLibraryList();
/** The shelves scrolled by `distance` from their top, as iOS counts it: from under the bar. */
const scrollBy = (distance: number) => scrollNative(distance - HEADER);
const line = (index: number) => shelves().getAllByTestId('tile-line')[index]!;
/**
 * The curves of the last tile of a line: in jest, Reanimated tells a style that several views share to
 * the last one only (`jestAnimatedValues`). « The tiles of a line glide by one style » covers the others.
 */
const curvesOf = (index: number) =>
  within(line(index)).getAllByTestId('ink-pattern-glide', hidden).at(-1)!;
/** How far the curves of a line are from their place. */
const glideOf = (index: number) => Number(drawnStyle(curvesOf(index)).transform?.[0]?.translateY);

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await act(async () => Dimensions.set({ window: jestWindow }));
  await tearDown();
});

describe('The curves of the tiles glide with the scroll', () => {
  test('The curves glide by a small share of the scroll', async () => {
    await showShelves();
    expect([0, 1, 2].map(glideOf)).toEqual([0, 0, 0]);
    const drawn = jest.spyOn(inkPattern, 'InkPattern');

    await scrollBy(200);

    expect([0, 1, 2].map(glideOf)).toEqual([12, 12, 12]);
    // The tiles only follow the list, as any row: neither they nor their frame move by themselves.
    const [tile] = within(line(0)).getAllByTestId('category');
    expect(styleOf(tile!).transform).toEqual([{ scale: 1 }]);
    expect(styleOf(within(tile!).getByTestId('ink-pattern', hidden)).transform).toBeUndefined();

    await scrollBy(0);
    expect([0, 1, 2].map(glideOf)).toEqual([0, 0, 0]);
    // Pulled below their top, they stay.
    await scrollBy(-80);
    expect([0, 1, 2].map(glideOf)).toEqual([0, 0, 0]);
    // React was told nothing of it.
    expect(drawn).not.toHaveBeenCalled();
  });

  test('the title that folds during the scroll makes no jump', async () => {
    await showShelves();
    await scrollBy(200);
    expect(glideOf(0)).toBe(12);

    // iOS tells a shorter bar: the shelves are no less far from their top.
    await setHeaderHeight(HEADER - 52);
    expect(glideOf(0)).toBe(12);
    await scrollBy(210);
    expect(glideOf(0)).toBeCloseTo(12.6);

    await scrollBy(0);
    await setHeaderHeight(HEADER);
    expect(glideOf(0)).toBe(0);
  });

  test('The curves cover the tile all along', async () => {
    // Six lines of name.
    const highest = 276;
    const shown = 4;
    for (const [width, height] of [
      [320, 568],
      [440, 956],
    ] as const) {
      await showShelves({ width, height, tile: highest });
      const top = HEADER + SECTION + HEADING + shown * (highest + 12);
      const [enters, leaves] = [top - height, top + highest];
      const image = styleOf(within(curvesOf(shown)).getByTestId('ink-pattern-image', hidden));

      const seen: number[] = [];
      for (let distance = 0; distance <= leaves + 400; distance += 50) {
        await scrollBy(distance);
        const glide = glideOf(shown);
        // From the middle of the tile, where the drawing hangs.
        const from = Number(image.marginTop) + glide;
        expect(from).toBeLessThanOrEqual(-highest / 2);
        expect(from + Number(image.height)).toBeGreaterThanOrEqual(highest / 2);
        expect(glide).toBeLessThanOrEqual(52);
        if (distance <= enters) {
          expect(glide).toBe(0);
        }
        seen.push(glide);
      }
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      // It moved while it crossed the screen, then no more.
      const over = seen.slice(Math.ceil(leaves / 50));
      expect(over.length).toBeGreaterThan(5);
      expect(new Set(over).size).toBe(1);
      expect(over[0]).toBeGreaterThan(45);
      await screen.unmount();
    }
  });

  test('The curves are still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showShelves();

    await scrollBy(600);

    expect([0, 1, 4].map(glideOf)).toEqual([0, 0, 0]);
  });

  test('the tiles of a line glide by one style', async () => {
    const drawn = jest.spyOn(inkPattern, 'InkPattern');
    await showShelves();

    const styles = new Map(drawn.mock.calls.map(([{ id, glide }]) => [id, glide]));
    expect(styles.size).toBe(40);
    expect(new Set(styles.values()).size).toBe(20);
  });

  test('nothing is written for a line out of sight', async () => {
    await showShelves();
    await scrollBy(1000);
    const written = (index: number) =>
      (curvesOf(index).props.jestAnimatedStyle as { value: object }).value;
    const before = [0, 6, 19].map(written);

    await scrollBy(1010);

    const after = [0, 6, 19].map(written);
    expect(after.map((value, index) => value === before[index])).toEqual([true, false, true]);
  });

  test('a line starts from its place at the bottom of the screen, wherever the shelves put it', async () => {
    await showShelves();
    const enters = HEADER + lineAt(6) - 874;
    expect(enters).toBeGreaterThan(400);
    await scrollBy(enters);
    expect(glideOf(6)).toBe(0);
    await scrollBy(enters + 100);
    expect(glideOf(6)).toBeCloseTo(6);

    // A block comes above the categories, « À envoyer »: the line is lower by as much.
    await layOut(shelves().getByTestId('tiles-section'), SECTION + 60, 4000);
    await scrollBy(enters + 160);
    expect(glideOf(6)).toBeCloseTo(6);
  });
});
