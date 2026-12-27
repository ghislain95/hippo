// The sea the library ends in (living-library design D5), on the app's real routes, with the real engine
// of Reanimated for what moves.
import { AccessibilityInfo, StyleSheet } from 'react-native';
import * as ReactNative from 'react-native';

import { drawnStyle, givenAnimation, resetReducedMotion } from '@/testing/motion';
// What Aujourd'hui, mounted under the library, gives to the bricks of the shelves.
import '@/features/today/usePageScroll';
import '@/ui/art/InkThread';
import '@/ui/motion/ElasticReveal';
import './Shore';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act } from 'expo-router/testing-library';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  goBack,
  inLibraryList,
  inTab,
  press,
  pressTab,
  readTexts,
  renderApp,
  settle,
  styleOf,
  textOf,
  typeSearch,
  within,
  type AppOptions,
} from '@/testing/renderApp';
import { blend } from '@/testing/blend';
import { contrast } from '@/ui/colour';
import { AMBIENT_MS } from '@/ui/motion/movements';

import {
  followShelves,
  HEADER,
  layOutShelves,
  lowerBy,
  resetWindow,
  setWindow,
  WINDOW,
} from './__fixtures__/laidOut';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
let scrollTo: ReturnType<typeof followShelves>;
/** Where the sea begins and ends, from the top of the shelves. */
let sea = { top: 0, height: 0 };

const items = (count: number, overrides: Partial<Item> = {}) =>
  Array.from({ length: count }, () => anItem({ category_id: 3, ...overrides }));

async function showShelves(content: AppOptions['content'], fontScale = 1) {
  await setWindow(fontScale);
  scrollTo = followShelves();
  const app = await renderApp({
    content: {
      // Enough for the sea to be under the window.
      categories: Array.from({ length: 10 }, (_, i) => aCategory(i + 1, `Racine ${i + 1}`)),
      ...content,
    },
  });
  await pressTab('library');
  await layOut();
  return app;
}

async function layOut() {
  const laid = await layOutShelves();
  const last = laid.at(-1)!;
  if (last.block.props.testID === 'shore') {
    sea = last;
  }
}

const shelves = () => inLibraryList();
const shore = () => shelves().getByTestId('shore', hidden);
const inSea = (testID: string) => within(shore()).getByTestId(testID, hidden);
const words = () => within(shore()).getByTestId('odometer-text', hidden);
const digits = () =>
  within(words())
    .getAllByTestId('odometer-strip', hidden)
    .map((strip) => {
      const [step] = drawnStyle(strip).transform as unknown as [{ translateY: string }];
      return Math.abs(parseFloat(step.translateY)) / 10;
    });
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

/** The shelves scrolled, by hand, until `part` of the sea is over the bottom of the window. */
const showSea = (part: number) =>
  scrollTo(HEADER + sea.top - WINDOW.height + part * sea.height, 1_000);
const waves = () => ['far', 'middle', 'near'].map((of) => lowerBy(inSea(`shore-${of}`)));
const swims = () => givenAnimation(inSea('shore-swimmer'));

beforeEach(resetReducedMotion);

afterEach(async () => {
  jest.restoreAllMocks();
  await resetWindow();
  await tearDown();
});

describe('The library ends in the sea', () => {
  test('The sea comes with the first fiche', async () => {
    const pending = items(2, { status: 'queued', content_ok: null });
    const app = await showShelves({ items: pending });
    expect(shelves().queryByTestId('shore', hidden)).toBeNull();

    await app.syncs({ items: [{ ...pending[0]!, status: 'analyzed', content_ok: true }] });
    await settle();

    expect(textOf(words())).toBe('2 choses dorment là-dessous.');
    expect(shelves().getByLabelText('2 choses dorment là-dessous.')).toBe(words());
    // After the last shelf.
    expect(readTexts(shelves().getByTestId('list-header')).map(textOf).slice(-3)).toEqual([
      'Appui long sur une catégorie, un type ou un tag pour le gérer.',
      '2 choses dorment là-dessous.',
      'Plonger dans ta mémoire',
    ]);
  });

  test('One item sleeps alone', async () => {
    await showShelves({ items: items(1) });
    expect(words().props.accessibilityLabel).toBe('1 chose dort là-dessous.');
  });

  test('The sea leads to « Plonger »', async () => {
    const app = await showShelves({ items: items(2) });

    await press(within(shore()).getByRole('button', { name: 'Plonger dans ta mémoire' }));

    expect(app.pathname()).toBe('/dive');
    await goBack();
    expect(app.pathname()).toBe('/library');
  });

  test('No sea under the results of a search', async () => {
    await showShelves({ items: items(2, { title: 'Tarte' }) });

    await typeSearch('tarte');
    await settle();
    expect(shelves().queryByTestId('shore', hidden)).toBeNull();

    await typeSearch('');
    await settle();
    expect(shore()).toBeTruthy();
  });

  test('The waves rise with the end of the shelves', async () => {
    await showShelves({ items: items(2) });
    expect(sea.top + HEADER).toBeGreaterThan(WINDOW.height);
    expect(waves()).toEqual([160, 110, 60]);
    expect(lowerBy(inSea('shore-mascot'))).toBe(120);

    await showSea(0.5);
    waves().forEach((wave, index) => expect(wave).toBeCloseTo([80, 55, 30][index]!));
    await showSea(1);
    expect(waves()).toEqual([0, 0, 0]);
    // Further, as when the end is pulled, they stay there.
    await showSea(1.4);
    expect(waves()).toEqual([0, 0, 0]);

    await scrollTo(0, 1_000);
    expect(waves()).toEqual([160, 110, 60]);
    // Their water goes on under all that is below.
    expect(styleOf(inSea('shore-sea')).bottom).toBe(-WINDOW.height);
  });

  test('Its number rolls when it is reached', async () => {
    await showShelves({ items: items(347, { title: 'Tarte' }) });
    await pass(3_000);
    await showSea(0.4);
    await pass(3_000);
    expect(digits()).toEqual([0, 0, 0]);
    expect(words().props.accessibilityLabel).toBe('347 choses dorment là-dessous.');

    await showSea(1);
    await pass(100);
    expect(digits()[0]).toBeGreaterThan(0);
    expect(digits()[0]).toBeLessThan(3);
    await pass(1_200);
    expect(digits()).toEqual([3, 4, 7]);

    await scrollTo(0, 1_000);
    await showSea(1);
    expect(digits()).toEqual([3, 4, 7]);

    await typeSearch('tarte');
    await settle();
    await typeSearch('');
    await act(async () => jest.advanceTimersByTimeAsync(0));
    expect(digits()).toEqual([3, 4, 7]);
  });

  test.each(['light', 'dark'] as const)(
    'What is written on the sea is readable, in the %s theme',
    async (scheme) => {
      jest.spyOn(ReactNative, 'useColorScheme').mockImplementation(() => scheme);
      await showShelves({ items: items(2) });

      // As it is seen: the near water lets a little of what is under it through.
      const [near, middle] = ['near', 'middle'].map((sea) => styleOf(inSea(`wave-${sea}-depth`)));
      const water = blend(
        String(near!.backgroundColor),
        String(middle!.backgroundColor),
        Number(near!.opacity),
      );
      const [word] = within(words()).getAllByText(/chose/, hidden);
      expect(contrast(String(styleOf(word!).color), water)).toBeGreaterThanOrEqual(4.5);
    },
  );

  test('The sea is still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showShelves({ items: items(12) });

    for (const part of [-1, 0.3, 1]) {
      await showSea(part);
      expect(waves()).toEqual([0, 0, 0]);
      expect(lowerBy(inSea('shore-mascot'))).toBe(0);
      expect(digits()).toEqual([1, 2]);
      expect(swims()?.animationPlayState ?? 'paused').toBe('paused');
    }
  });

  test('At the accessibility text sizes the sea keeps its words', async () => {
    await showShelves({ items: items(2) }, 2);

    expect(within(shore()).queryByTestId('mascot', hidden)).toBeNull();
    expect(words().props.accessibilityLabel).toBe('2 choses dorment là-dessous.');
    const [word] = within(words()).getAllByText(/dessous/, hidden);
    expect(word!.props.numberOfLines).toBeUndefined();
    // Wider than an iPhone at the largest size: on two lines, in the middle too.
    expect(styleOf(word!).textAlign).toBe('center');
    expect(within(shore()).getByRole('button', { name: 'Plonger dans ta mémoire' })).toBeVisible();
  });
});

describe('The mascot keeps to a few places', () => {
  test('The library has one mascot, in its sea', async () => {
    await showShelves({ items: items(2) });
    const mascots = () => inTab('library').queryAllByTestId('mascot', hidden);
    expect(mascots()).toHaveLength(1);
    expect(within(shore()).getByTestId('mascot', hidden)).toBe(mascots()[0]);

    await typeSearch('introuvable');
    await settle();
    expect(shelves().getByText('Aucun résultat')).toBeVisible();
    expect(mascots()).toHaveLength(1);
  });

  test('The mascot swims only while the sea is seen', async () => {
    await showShelves({ items: items(2) });
    const drift = () => givenAnimation(inSea('wave-near-drift'))?.animationPlayState;
    expect([swims(), drift()]).toEqual([null, 'paused']);
    const rests = drawnStyle(inSea('shore-swimmer')).transform;

    await showSea(1);
    await settle();
    const given = swims()!;
    expect([given.animationPlayState, drift()]).toEqual(['running', 'running']);
    // It starts where it rests, and is there again after each of its four crossings of the minute.
    const [duration, delay] = [given.animationDuration, given.animationDelay].map(Number);
    expect(AMBIENT_MS % duration!).toBe(0);
    const { from, to } = given.animationName as Record<
      'from' | 'to',
      { transform: [{ translateX: number }] }
    >;
    expect(given.animationDirection).toBe('reverse');
    const part = -delay! / duration!;
    const [start, end] = [from, to].map(({ transform }) => transform[0].translateX);
    expect(rests).toEqual([{ translateX: expect.closeTo(end! + (start! - end!) * part) }]);
    // In sight, to its left.
    const { left } = StyleSheet.flatten(inSea('shore-swimmer').props.style) as { left: number };
    expect(left + rests![0]!.translateX!).toBeCloseTo(0.3 * WINDOW.width);

    await pass(AMBIENT_MS);
    expect([swims()?.animationPlayState, drift()]).toEqual(['paused', 'paused']);

    await scrollTo(0, 1_000);
    await settle();
    expect([swims(), drift()]).toEqual([null, 'paused']);
    await showSea(1);
    await settle();
    expect(swims()?.animationPlayState).toBe('running');
  });

  test('under another screen it stops where it is', async () => {
    await showShelves({ items: items(2) });
    await showSea(1);
    await settle();

    await press(within(shore()).getByRole('button', { name: 'Plonger dans ta mémoire' }));
    await settle();

    const covered = within(inTab('library').getAllByTestId('library-list', hidden)[0]!);
    for (const part of ['shore-swimmer', 'shore-bob']) {
      expect(givenAnimation(covered.getByTestId(part, hidden))?.animationPlayState).toBe('paused');
    }
  });
});
