// Pas à pas on its own (fiche-step-by-step design D1, D2, D5), under a Modal that behaves as iOS's:
// React Native keeps an iOS modal's content mounted after `visible` turns false, until the native
// `onDismiss` (`Libraries/Modal/Modal.js`, `isRendered`), which may never come. React Native's jest
// mock unmounts it at once instead, so the screen tests alone cannot prove the release on the device.
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import {
  AccessibilityInfo,
  Dimensions,
  ScrollView,
  StyleSheet,
  type ViewStyle,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { symbolsOf } from '@/ui/__fixtures__/state';

import recipeExample from '../../../../../docs/prompt/schemas/examples/recipe.json';
import { StepMode, type StepPage } from './StepMode';
import { recipePages, tutorialPages } from './stepPages';
import { StepStroke } from './StepStroke';

jest.mock('react-native/Libraries/Modal/Modal', () => ({
  __esModule: true,
  // Its content stays drawn whatever `visible` says, as on iOS before `onDismiss`.
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));

type KeepAwake = { activateKeepAwakeAsync: jest.Mock; deactivateKeepAwake: jest.Mock };
const keepAwake = () => jest.requireMock<KeepAwake>('expo-keep-awake');

/** Each call keeping the screen awake or letting it sleep, in order. */
function keepAwakeCalls(): string[] {
  const { activateKeepAwakeAsync: on, deactivateKeepAwake: off } = keepAwake();
  return [
    ...on.mock.calls.map(([tag], i) => ({
      call: `activate ${tag}`,
      at: on.mock.invocationCallOrder[i]!,
    })),
    ...off.mock.calls.map(([tag], i) => ({
      call: `deactivate ${tag}`,
      at: off.mock.invocationCallOrder[i]!,
    })),
  ]
    .sort((a, b) => a.at - b.at)
    .map(({ call }) => call);
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const onPage = jest.fn<void, [number]>();
const onClose = jest.fn<void, [number]>();
const onDone = jest.fn();

function mode(visible: boolean, pages: readonly StepPage[], at = 0) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <StepMode
        visible={visible}
        pages={pages}
        at={at}
        onPage={onPage}
        onClose={onClose}
        onDone={onDone}
      />
    </SafeAreaProvider>
  );
}

const pagesOf = (steps: readonly string[]) =>
  recipePages({
    ingredients: recipeExample.fiche.ingredients,
    steps,
    stepKeys: steps.map((_, index) => `steps/${index}`),
    portions: { written: null, servings: null, chosen: 1 },
    onPortions: () => undefined,
    factor: 1,
    editsOf: () => [],
    ticked: new Set(),
    onToggle: () => undefined,
  });

function cooking(
  visible: boolean,
  { steps = recipeExample.fiche.steps, at = 0 }: { steps?: readonly string[]; at?: number } = {},
) {
  return mode(visible, pagesOf(steps), at);
}

/** A tutorial of this many steps, « Étape 1 sur N » first. */
const tutorial = (steps: number) =>
  tutorialPages({
    prerequisites: [],
    steps: Array.from({ length: steps }, (_, index) => ({
      title: `Titre ${index + 1}`,
      body: `Texte fictif ${index + 1}.`,
    })),
    expected_result: null,
    troubleshooting: [],
  });

const title = () => screen.getByRole('header').props.accessibilityLabel as string;
/** The same in a tutorial, where a step has its own title under the one of its page. */
const tutorialTitle = () => screen.getAllByRole('header')[0]!.props.accessibilityLabel as string;
const button = (name: string) => screen.getByRole('button', { name });

async function next(times: number): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await fireEvent.press(button('Suivante'));
  }
}

const { width } = Dimensions.get('window');
const standardWindow = Dimensions.get('window');
const pager = () => screen.getByTestId('step-pages');
/** What iOS tells of the pager at `page`, which may be between two. */
const pagerEvent = (event: 'momentumScrollEnd' | 'scrollBeginDrag' | 'scroll', page: number) =>
  fireEvent(pager(), event, { nativeEvent: { contentOffset: { x: page * width, y: 0 } } });

/** A finger that lets the pager go at `page`, bound for `target`. */
const letsGo = (page: number, target: number) =>
  fireEvent(pager(), 'scrollEndDrag', {
    nativeEvent: {
      contentOffset: { x: page * width, y: 0 },
      targetContentOffset: { x: target * width, y: 0 },
    },
  });
/** A finger laid on the pages or lifted from them, and those then on the screen, on the pages or not. */
const touch = (
  event: 'touchStart' | 'touchEnd' | 'touchCancel',
  finger: number,
  onScreen: readonly number[],
) => {
  const touches = onScreen.map((identifier) => ({ identifier }));
  return fireEvent(pager(), event, {
    nativeEvent: { changedTouches: [{ identifier: finger }], touches },
  });
};

/** React Native's jest setup replaces ScrollView by a class whose scrollTo is one jest function. */
const scrollTo = () =>
  (ScrollView as unknown as { prototype: { scrollTo: jest.Mock<void, [unknown]> } }).prototype
    .scrollTo;

/** Moves the pager to `to` and gives each position where a page on screen is not drawn. */
async function emptyOnTheWay(from: number, to: number): Promise<number[]> {
  const empty: number[] = [];
  const steps = Math.round(Math.abs(to - from) * 10);
  for (let step = 0; step <= steps; step += 1) {
    const position = Math.round(from * 10 + Math.sign(to - from) * step) / 10;
    await pagerEvent('scroll', position);
    const drawnPages = within(pager())
      .getAllByTestId(/^step-(?:page|place)$/, { includeHiddenElements: true })
      .map(({ props }) => props.testID === 'step-page');
    expect(drawnPages.filter(Boolean).length).toBeLessThanOrEqual(3);
    if (!drawnPages[Math.floor(position)] || !drawnPages[Math.ceil(position)]) {
      empty.push(position);
    }
  }
  return empty;
}

/** The texts drawn, those hidden from VoiceOver included. */
const drawn = (text: RegExp) =>
  screen
    .queryAllByText(text, { includeHiddenElements: true })
    .map((node) => node.props.children as unknown)
    .flat()
    .join('|');

beforeEach(() => {
  jest.useFakeTimers();
  keepAwake().activateKeepAwakeAsync.mockClear();
  keepAwake().deactivateKeepAwake.mockClear();
  [onPage, onClose, onDone, scrollTo()].forEach((mock) => mock.mockClear());
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
});

afterEach(() => {
  Dimensions.set({ window: standardWindow });
  jest.useRealTimers();
});

describe('Pas à pas holds the screen awake while it is shown, as iOS presents it', () => {
  test('hiding the mode releases the screen while its content is still mounted', async () => {
    const { rerender, unmount } = await render(cooking(true));
    expect(keepAwakeCalls()).toEqual(['activate hippo-cooking']);

    await rerender(cooking(false));
    expect(screen.getByTestId('step-mode')).toBeTruthy();
    expect(keepAwakeCalls()).toEqual(['activate hippo-cooking', 'deactivate hippo-cooking']);

    await unmount();
    expect(keepAwakeCalls()).toEqual(['activate hippo-cooking', 'deactivate hippo-cooking']);
  });

  test('unmounting the mode while shown releases the screen', async () => {
    const { unmount } = await render(cooking(true));

    await act(async () => unmount());

    expect(keepAwakeCalls()).toEqual(['activate hippo-cooking', 'deactivate hippo-cooking']);
  });

  test('each opening starts on the page it is given', async () => {
    const { rerender } = await render(cooking(true));
    await next(2);
    expect(title()).toBe('Étape 2 sur 3');
    expect(onPage.mock.calls).toEqual([[1], [2]]);

    await rerender(cooking(false, { at: 2 }));
    await rerender(cooking(true, { at: 2 }));
    expect(title()).toBe('Étape 2 sur 3');

    // « Terminé »: the page shown stays while iOS takes the mode away, the next opening starts over.
    await rerender(cooking(false, { at: 0 }));
    expect(title()).toBe('Étape 2 sur 3');
    await rerender(cooking(true, { at: 0 }));

    expect(title()).toBe('Ingrédients');
    expect(keepAwakeCalls()).toEqual([
      'activate hippo-cooking',
      'deactivate hippo-cooking',
      'activate hippo-cooking',
      'deactivate hippo-cooking',
      'activate hippo-cooking',
    ]);
  });

  test('a page beyond the steps of a new fiche shows its last step', async () => {
    const { rerender } = await render(cooking(true));
    await next(3);
    expect(title()).toBe('Étape 3 sur 3');

    await rerender(cooking(true, { steps: ['Une seule étape.'] }));

    expect(title()).toBe('Étape 1 sur 1');
    expect(screen.getByText('Une seule étape.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Terminé' })).toBeVisible();
  });

  test('the page of a shorter fiche is brought on screen, and stays when steps come back', async () => {
    const { rerender } = await render(cooking(true));
    await next(3);
    await pagerEvent('momentumScrollEnd', 3);
    scrollTo().mockClear();

    await rerender(cooking(true, { steps: ['Une seule étape.'] }));

    expect(scrollTo().mock.calls).toEqual([[{ x: width, animated: false }]]);
    expect(await emptyOnTheWay(1, 1)).toEqual([]);

    await rerender(cooking(true));

    expect(title()).toBe('Étape 1 sur 3');
    expect(scrollTo()).toHaveBeenCalledTimes(1);
    await fireEvent.press(button('Fermer'));
    expect(onClose.mock.calls).toEqual([[1]]);
  });
});

describe('Pas à pas stays on its page while the others change', () => {
  const page = (key: string) => ({ key, title: `Page ${key}`, reached: 1, draw: () => null });
  const pagesNamed = (keys: string) => [...keys].map(page);

  test('a page removed or added above it moves the pager, not the page', async () => {
    const { rerender } = await render(mode(true, pagesNamed('abcd'), 2));
    scrollTo().mockClear();

    await rerender(mode(true, pagesNamed('acd'), 2));
    expect(title()).toBe('Page c');
    await rerender(mode(true, pagesNamed('axbcd'), 2));

    expect(title()).toBe('Page c');
    expect(scrollTo().mock.calls).toEqual([
      [{ x: width, animated: false }],
      [{ x: 3 * width, animated: false }],
    ]);
    expect(await emptyOnTheWay(3, 3)).toEqual([]);
    await fireEvent.press(button('Fermer'));
    expect(onClose.mock.calls).toEqual([[3]]);
  });

  test('its own removal shows the next one, which stays when it comes back', async () => {
    const { rerender } = await render(mode(true, pagesNamed('abc'), 1));

    await rerender(mode(true, pagesNamed('ac'), 1));
    expect(title()).toBe('Page c');
    await rerender(mode(true, pagesNamed('abc'), 1));

    expect(title()).toBe('Page c');
  });

  test('a page added after it scrolls nothing', async () => {
    const { rerender } = await render(mode(true, pagesNamed('ab'), 1));
    scrollTo().mockClear();

    await rerender(mode(true, pagesNamed('abx'), 1));
    await rerender(mode(true, pagesNamed('ax'), 1));

    expect(title()).toBe('Page x');
    expect(scrollTo()).not.toHaveBeenCalled();
  });
});

describe('Pas à pas stays on its page while the others change and the pager moves', () => {
  const pagesNamed = (keys: string) =>
    [...keys].map((key) => ({
      key,
      title: `Page ${key}`,
      reached: 1,
      draw: () => <StepStroke />,
    }));
  const quiet = () => act(async () => jest.advanceTimersByTime(1_000));
  const asked = () => scrollTo().mock.calls.map(([to]) => (to as { x: number }).x / width);
  /** Whether the stroke of each page drawn is there. */
  const strokes = () =>
    screen.getAllByTestId('unrolled', { includeHiddenElements: true }).map(({ props }) => {
      const { transform } = StyleSheet.flatten<ViewStyle>(props.style) ?? {};
      return (transform as [{ translateX: string }])[0].translateX === '0%';
    });
  const stopsAt = async (page: number) => {
    await pagerEvent('scroll', page);
    await pagerEvent('momentumScrollEnd', page);
    await quiet();
  };

  test.each([
    ['added', 'axbcdef', 4],
    ['removed', 'acdef', 2],
  ])('a page %s above the one asked, on the way to it', async (_, keys, rank) => {
    const { rerender } = await render(mode(true, pagesNamed('abcdef'), 1));
    await next(2);
    await emptyOnTheWay(1, 1.6);
    scrollTo().mockClear();
    await rerender(mode(true, pagesNamed(keys), 1));
    // The end of the scroll that this replaced.
    await pagerEvent('momentumScrollEnd', 1.6);
    expect(title()).toBe('Page d');
    await stopsAt(rank);

    expect([title(), asked(), strokes()]).toEqual(['Page d', [rank], [false, true, false]]);
  });

  test('the page asked is removed on the way to it, then the last one', async () => {
    const { rerender } = await render(mode(true, pagesNamed('abcd'), 1));
    await next(1);
    await emptyOnTheWay(1, 1.5);
    await rerender(mode(true, pagesNamed('abd'), 1));
    await stopsAt(2);
    expect([title(), strokes()]).toEqual(['Page d', [false, true]]);

    scrollTo().mockClear();
    await rerender(mode(true, pagesNamed('ab'), 1));
    await pagerEvent('scroll', 1);
    await quiet();
    expect([title(), asked(), strokes()]).toEqual(['Page b', [1], [false, true]]);
    await pagerEvent('momentumScrollEnd', 0);
    expect(title()).toBe('Page a');
  });

  test('a page added above keeps the stroke of the one shown', async () => {
    const { rerender } = await render(mode(true, pagesNamed('abcd'), 2));
    await rerender(mode(true, pagesNamed('axbcd'), 2));

    expect([title(), strokes()]).toEqual(['Page c', [false, true, false]]);
  });

  test('a page added above under a finger that drags', async () => {
    const { rerender } = await render(mode(true, pagesNamed('abcd'), 1));
    await touch('touchStart', 1, [1]);
    await pagerEvent('scrollBeginDrag', 1);
    await emptyOnTheWay(1, 1.4);
    await rerender(mode(true, pagesNamed('axbcd'), 1));
    // The pager brought to its page at once, whose end iOS tells.
    await pagerEvent('scroll', 2);
    await pagerEvent('momentumScrollEnd', 2);
    await pagerEvent('scroll', 2.6);
    await touch('touchEnd', 1, []);
    await stopsAt(3);

    expect([title(), strokes()]).toEqual(['Page c', [false, true, false]]);
  });
});

describe('The pages drawn follow the pager', () => {
  test('a shorter fiche then a longer one, before iOS tells where the pager is', async () => {
    const { rerender } = await render(mode(true, tutorial(8), 6));

    await rerender(mode(true, tutorial(2), 6));
    await rerender(mode(true, tutorial(8), 6));

    expect(tutorialTitle()).toBe('Étape 2 sur 8');
    expect(drawn(/^Titre/)).toBe('Titre 1|Titre 2|Titre 3');
  });

  test('scrolling from a page to the next does not draw them at each event', async () => {
    const draw = jest.fn(() => null);
    const pages = Array.from({ length: 6 }, (_, index) => ({
      key: `${index}`,
      title: `Étape ${index + 1} sur 6`,
      reached: index + 1,
      draw,
    }));
    await render(mode(true, pages));
    await pagerEvent('scroll', 0.05);
    draw.mockClear();

    for (let position = 0.1; position < 0.95; position += 0.05) {
      await pagerEvent('scroll', position);
    }

    // The three pages once more at most, whatever the number of events.
    expect(draw.mock.calls.length).toBeLessThanOrEqual(3);
  });
});

describe('Pas à pas shows a recipe one step at a time', () => {
  test('The line fills with the steps', async () => {
    await render(cooking(true, { steps: ['Un.', 'Deux.', 'Trois.', 'Quatre.'] }));
    const line = () => screen.getByTestId('step-line', { includeHiddenElements: true });
    const filled = () => {
      const fill = within(line()).getByTestId('progress-fill', { includeHiddenElements: true });
      const { transform } = StyleSheet.flatten(fill.props.style) as {
        transform: { scaleX: number }[];
      };
      return transform[0]?.scaleX;
    };
    expect(filled()).toBe(0);

    await next(2);

    expect(title()).toBe('Étape 2 sur 4');
    expect(filled()).toBe(0.5);
    expect(line().props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    });
    await next(2);
    expect(filled()).toBe(1);
  });

  test('« Terminé » and « Fermer » are told apart', async () => {
    await render(cooking(true, { steps: ['Un.'] }));
    await fireEvent.press(button('Fermer'));
    expect([onClose, onDone].map((mock) => mock.mock.calls.length)).toEqual([1, 0]);

    await next(1);
    await fireEvent.press(button('Terminé'));

    expect([onClose, onDone].map((mock) => mock.mock.calls.length)).toEqual([1, 1]);
    // « Fermer » says which page is left.
    expect(onClose.mock.calls).toEqual([[0]]);
  });
});

describe('A finger turns the pages', () => {
  test('The page is told once, at the end of the momentum', async () => {
    await render(cooking(true));

    await pagerEvent('scrollBeginDrag', 0);
    expect(onPage).not.toHaveBeenCalled();
    await pagerEvent('momentumScrollEnd', 1);
    await pagerEvent('momentumScrollEnd', 1);

    expect(title()).toBe('Étape 1 sur 3');
    expect(onPage.mock.calls).toEqual([[1]]);
  });

  test('A page taken again before the end of its momentum has its neighbours drawn', async () => {
    await render(mode(true, tutorial(6)));

    await pagerEvent('scrollBeginDrag', 0);
    // Caught on its way to the second page: iOS tells no end of the first momentum.
    await pagerEvent('scrollBeginDrag', 0.8);

    expect(tutorialTitle()).toBe('Étape 2 sur 6');
    expect(drawn(/^Titre/)).toBe('Titre 1|Titre 2|Titre 3');
  });

  test('A momentum taken again before its half has its pages drawn all the way', async () => {
    await render(mode(true, tutorial(6)));
    const empty: number[] = [];

    await pagerEvent('scrollBeginDrag', 0);
    for (const [from, to] of [
      [0, 0.4],
      [0.4, 1.3],
      [1.3, 2.4],
      [2.4, 1.2],
      [1.2, 0],
    ] as const) {
      await pagerEvent('scrollBeginDrag', from);
      empty.push(...(await emptyOnTheWay(from, to)));
    }

    expect(empty).toEqual([]);
  });

  test('What iOS tells of the pager while the mode goes away changes no page', async () => {
    const { rerender } = await render(cooking(true, { at: 3 }));
    await rerender(cooking(false, { at: 0 }));

    // React Native ends the momentum of a scroll view taken away, wherever it is.
    await pagerEvent('momentumScrollEnd', 2);

    expect(onPage).not.toHaveBeenCalled();
  });
});

describe('A button pressed again before the page stops leaves nothing empty on screen', () => {
  const back = async (times: number) => {
    for (let i = 0; i < times; i += 1) {
      await fireEvent.press(button('Précédente'));
    }
  };

  test.each([1, 2, 3])('%d presses, then as many back', async (presses) => {
    await render(mode(true, tutorial(8), 2));

    await next(presses);
    expect(tutorialTitle()).toBe(`Étape ${3 + presses} sur 8`);
    expect(await emptyOnTheWay(2, 2 + presses)).toEqual([]);
    await pagerEvent('momentumScrollEnd', 2 + presses);
    await back(presses);

    expect(tutorialTitle()).toBe('Étape 3 sur 8');
    expect(await emptyOnTheWay(2 + presses, 2)).toEqual([]);
  });

  test('Pressed again on the way, then back before it stops', async () => {
    await render(mode(true, tutorial(8)));

    await next(1);
    const empty = await emptyOnTheWay(0, 0.5);
    await next(3);
    empty.push(...(await emptyOnTheWay(0.5, 2.6)));
    await back(3);
    empty.push(...(await emptyOnTheWay(2.6, 1)));

    expect(empty).toEqual([]);
    expect(tutorialTitle()).toBe('Étape 2 sur 8');
  });
});

describe('Pas à pas shows the page last asked for', () => {
  /** iOS says nothing of the pager for that long. */
  const quiet = () => act(async () => jest.advanceTimersByTime(1_000));
  const asked = () => scrollTo().mock.calls.map(([to]) => (to as { x: number }).x / width);

  test('Buttons pressed before the page stops lead to the last one asked', async () => {
    await render(cooking(true, { at: 1 }));
    await next(1);
    await emptyOnTheWay(1, 1.3);
    await next(1);
    // The end of the first scroll, that the second one has replaced.
    await pagerEvent('momentumScrollEnd', 1.3);
    expect(title()).toBe('Étape 3 sur 3');
    await emptyOnTheWay(1.3, 1.8);
    await fireEvent.press(button('Précédente'));
    await pagerEvent('momentumScrollEnd', 1.8);
    expect(title()).toBe('Étape 2 sur 3');
    await emptyOnTheWay(1.8, 2);
    await pagerEvent('momentumScrollEnd', 2);
    await quiet();

    expect(title()).toBe('Étape 2 sur 3');
    expect(onPage.mock.calls).toEqual([[2], [3], [2]]);
    // Nothing more was asked of the pager.
    expect(asked()).toEqual([2, 3, 2]);
  });

  test('A finger that takes the pager on its way gets it back', async () => {
    await render(cooking(true));
    await next(2);
    await emptyOnTheWay(0, 0.7);
    await pagerEvent('scrollBeginDrag', 0.7);
    expect(title()).toBe('Étape 1 sur 3');

    await pagerEvent('momentumScrollEnd', 0);
    await quiet();
    expect(title()).toBe('Ingrédients');
    expect(asked()).toEqual([1, 2]);
  });

  test('A turn stopped on its way is ended', async () => {
    await render(cooking(true));
    await next(1);
    await fireEvent.press(button('Précédente'));
    // iOS moves nothing to where the pager still is, and the first scroll goes on to its end.
    await emptyOnTheWay(0, 1);
    await pagerEvent('momentumScrollEnd', 1);
    expect(title()).toBe('Ingrédients');
    scrollTo().mockClear();

    await quiet();
    expect(asked()).toEqual([0]);
    await pagerEvent('momentumScrollEnd', 0);
    await quiet();
    expect([title(), asked()]).toEqual(['Ingrédients', [0]]);
  });

  test('A turn that still moves is left alone', async () => {
    await render(cooking(true));
    await next(1);
    await next(1);
    await pagerEvent('momentumScrollEnd', 0.2);
    scrollTo().mockClear();
    for (let position = 0.3; position < 2; position += 0.1) {
      await act(async () => jest.advanceTimersByTime(100));
      await pagerEvent('scroll', position);
    }

    expect(asked()).toEqual([]);
  });

  test('A page let go right at its place is the one shown', async () => {
    await render(cooking(true));
    await pagerEvent('scrollBeginDrag', 0);
    await pagerEvent('scroll', 0.6);
    // On its way: the end of its momentum will tell the page.
    await letsGo(0.6, 1);
    expect(title()).toBe('Ingrédients');

    await pagerEvent('scrollBeginDrag', 0.4);
    await pagerEvent('scroll', 1);
    // iOS tells no end: there is no momentum.
    await letsGo(1, 1);
    expect(title()).toBe('Étape 1 sur 3');
    expect(onPage.mock.calls).toEqual([[1]]);
  });

  test.each(['touchEnd', 'touchCancel'] as const)(
    'A finger laid on a page stopped on its way holds it there, until its %s',
    async (leaves) => {
      await render(cooking(true));
      await next(1);
      await emptyOnTheWay(0, 0.4);
      scrollTo().mockClear();
      await touch('touchStart', 1, [1]);
      await pagerEvent('momentumScrollEnd', 0.4);
      await quiet();
      await touch('touchStart', 2, [1, 2]);
      await touch(leaves, 2, [1]);
      await quiet();
      expect(asked()).toEqual([]);

      await touch(leaves, 1, []);
      await quiet();
      expect([title(), asked()]).toEqual(['Étape 1 sur 3', [1]]);
    },
  );

  test('a finger that holds something else holds no page', async () => {
    await render(cooking(true));
    await next(1);
    await touch('touchStart', 1, [1, 7]);
    await pagerEvent('momentumScrollEnd', 0.4);
    scrollTo().mockClear();
    await touch('touchEnd', 1, [7]);
    await quiet();

    expect(asked()).toEqual([1]);
  });

  test('a finger laid on a page already stopped holds it too, and may take it', async () => {
    await render(cooking(true));
    await next(1);
    await pagerEvent('momentumScrollEnd', 0.4);
    scrollTo().mockClear();
    await touch('touchStart', 1, [1]);
    await quiet();
    await pagerEvent('scrollBeginDrag', 0.4);
    await touch('touchEnd', 1, []);
    await quiet();

    expect([title(), asked()]).toEqual(['Ingrédients', []]);
  });

  test('pages that iOS brought back by itself are no longer on their way', async () => {
    const { rerender } = await render(cooking(true, { at: 3 }));
    // Fewer steps: iOS brings the pager to the last one, where it then has nothing to scroll to.
    await rerender(cooking(true, { steps: ['Une seule étape.'] }));
    await pagerEvent('scroll', 1);
    await quiet();
    await rerender(cooking(true));

    // VoiceOver turns a page: iOS tells no finger.
    await pagerEvent('momentumScrollEnd', 2);
    expect(title()).toBe('Étape 2 sur 3');
  });

  test('a page asked where the pager still is ends its turn once nothing moves', async () => {
    await render(cooking(true));
    await next(1);
    await fireEvent.press(button('Précédente'));
    scrollTo().mockClear();
    await quiet();
    expect(asked()).toEqual([]);

    await pagerEvent('momentumScrollEnd', 1);
    expect(title()).toBe('Étape 1 sur 3');
  });

  test('A page stopped on its way when the mode is taken away asks nothing more', async () => {
    const { rerender } = await render(cooking(true));
    await next(1);
    await pagerEvent('momentumScrollEnd', 0.4);
    scrollTo().mockClear();
    // Its content stays mounted while iOS takes it away, and still tells of its pager and of the finger.
    await rerender(cooking(false, { at: 1 }));
    await quiet();
    expect(asked()).toEqual([]);
    await pagerEvent('momentumScrollEnd', 0.4);
    await touch('touchEnd', 1, []);
    await quiet();
    expect([title(), asked()]).toEqual(['Étape 1 sur 3', []]);

    await rerender(cooking(true, { at: 0 }));
    await next(1);
    await pagerEvent('momentumScrollEnd', 0.4);
    scrollTo().mockClear();
    await screen.unmount();
    await quiet();
    expect(asked()).toEqual([]);
  });
});

describe('Pas à pas is usable with large texts, VoiceOver and reduced motion', () => {
  test('A long step scrolls at the largest text size', async () => {
    Dimensions.set({ window: { ...standardWindow, fontScale: 3.118 } });
    const long = 'Remuer doucement la préparation. '.repeat(28).slice(0, 900).trim();
    await render(cooking(true, { steps: ['Un.', long, 'Trois.'], at: 2 }));

    const page = screen.getByTestId('step-page');
    expect(page.type).toBe('RCTScrollView');
    const text = within(page).getByText(long);
    expect(text).toBeVisible();
    expect(text.props.numberOfLines).toBeUndefined();
    for (const name of ['Précédente', 'Suivante', 'Fermer']) {
      expect(button(name)).toBeVisible();
      expect(within(page).queryByRole('button', { name })).toBeNull();
    }
    // On the narrowest iPhone, the arrow and « Suivante » may still need a line each.
    expect(StyleSheet.flatten(screen.getByTestId('step-buttons').props.style)).toMatchObject({
      flexWrap: 'wrap',
    });
  });

  // Seen on the simulator: under two lines of « L'écran reste allumé » and two buttons one above the
  // other, a step had a single line of the screen left.
  test.each([
    ['the largest standard text size', 1.353, false],
    ['the first accessibility one', 1.786, true],
    ['the largest accessibility one', 3.118, true],
  ])('What surrounds a step leaves it the screen, at %s', async (_size, fontScale, large) => {
    Dimensions.set({ window: { ...standardWindow, fontScale } });
    await render(cooking(true, { at: 2 }));

    const awake = "L'écran reste allumé";
    expect(screen.getByText(awake)).toBeVisible();
    // At the end of the page, which scrolls, rather than always under it.
    const inPage = within(screen.getByTestId('step-page')).queryByText(awake);
    expect(inPage !== null).toBe(large);

    const buttons = within(screen.getByTestId('step-buttons'));
    expect(buttons.queryByText('Précédente') === null).toBe(large);
    const arrows = symbolsOf(buttons.getByRole('button', { name: 'Précédente' }));
    expect(arrows).toEqual(large ? ['chevron.left'] : []);
    expect(buttons.getByText('Suivante')).toBeVisible();

    await fireEvent.press(button('Précédente'));
    expect(title()).toBe('Étape 1 sur 3');
  });

  test('VoiceOver follows the page shown', async () => {
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
    await render(cooking(true, { at: 1 }));
    await act(async () => jest.runOnlyPendingTimers());
    expect(focus).not.toHaveBeenCalled();

    await next(1);
    await act(async () => jest.runOnlyPendingTimers());

    expect(title()).toBe('Étape 2 sur 3');
    expect(focus.mock.calls).toEqual([[expect.anything(), 'focus']]);
    expect(focus.mock.calls[0]?.[0]).toMatchObject({
      props: { accessibilityLabel: 'Étape 2 sur 3' },
    });
    const hidden = screen
      .getAllByTestId('step-page', { includeHiddenElements: true })
      .map(({ props }) => props.accessibilityElementsHidden as boolean);
    expect(hidden).toEqual([true, false, true]);

    await fireEvent.press(button('Précédente'));
    await act(async () => jest.runOnlyPendingTimers());
    expect(focus).toHaveBeenCalledTimes(2);
  });

  test('With reduced motion the page changes at once', async () => {
    await render(cooking(true));
    await next(1);
    expect(scrollTo().mock.calls).toEqual([[{ x: width, animated: true }]]);
    const fillStyle = () => {
      const fill = screen.getByTestId('progress-fill', { includeHiddenElements: true });
      return StyleSheet.flatten(fill.props.style);
    };
    expect(fillStyle()).toMatchObject({ transitionProperty: 'transform' });
    await screen.unmount();
    scrollTo().mockClear();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(cooking(true));
    await next(1);

    expect(scrollTo().mock.calls).toEqual([[{ x: width, animated: false }]]);
    expect(fillStyle()).not.toHaveProperty('transitionProperty');
  });

  test('Forty steps draw three pages at most', async () => {
    // Opened there at once: the pager is at its page in its first drawing.
    await render(mode(true, tutorial(40), 19));

    expect(tutorialTitle()).toBe('Étape 20 sur 40');
    expect(drawn(/^Titre/)).toBe('Titre 19|Titre 20|Titre 21');
    expect(pager().props.contentOffset).toEqual({ x: 19 * width, y: 0 });
    expect(scrollTo()).not.toHaveBeenCalled();
    // Each at its own place, the others empty: a swipe finds the next one where it is.
    const places = within(pager()).getAllByTestId(/^step-(?:page|place)$/, {
      includeHiddenElements: true,
    });
    expect(places).toHaveLength(40);
    for (const place of places) {
      expect(StyleSheet.flatten(place.props.style)).toMatchObject({ width });
    }
    expect(places.map(({ props }) => props.testID).indexOf('step-page')).toBe(18);

    await next(1);
    expect(drawn(/^Titre/)).toBe('Titre 20|Titre 21|Titre 22');
    // The offset of the opening is not asked again: it would pull the pager back.
    expect(pager().props.contentOffset).toEqual({ x: 19 * width, y: 0 });
  });
});

describe('The name of a step is underlined each time its page is shown', () => {
  const hidden = { includeHiddenElements: true };
  /** How far each stroke is behind its edge, of the pages drawn: '0%' once it is whole. */
  const strokes = () =>
    // The check of an ingredient is unrolled too.
    screen
      .getAllByTestId('unrolled', hidden)
      .filter((one) => within(one).queryByTestId('stroke-image', hidden) !== null)
      .map((stroke) => {
        const { transform } = StyleSheet.flatten(stroke.props.style) as {
          transform: [{ translateX: string }];
        };
        return transform[0].translateX;
      });
  /** The size of the dot of each, at its end. */
  const dots = () =>
    screen.getAllByTestId('stroke-dot', hidden).map((dot) => {
      const { transform } = StyleSheet.flatten(dot.props.style) as {
        transform: [{ scale: number }];
      };
      return transform[0].scale;
    });
  const stops = (page: number) => pagerEvent('momentumScrollEnd', page);

  /** The scroll of the pager from a page to another, then its end. */
  const goes = async (from: number, to: number) => {
    await emptyOnTheWay(from, to);
    await stops(to);
  };

  test('The stroke of a step is drawn each time its page is shown', async () => {
    // The ingredients, then three steps: open on the first one.
    await render(cooking(true, { steps: ['Un.', 'Deux.', 'Trois.'], at: 1 }));
    expect([strokes(), dots()]).toEqual([
      ['0%', '-100%'],
      [1, 0],
    ]);
    const [, second] = screen.getAllByTestId('unrolled', hidden);
    expect(StyleSheet.flatten(second!.props.style)).toMatchObject({
      transitionProperty: 'transform',
      transitionDuration: 360,
    });

    await next(1);
    await pagerEvent('scroll', 1.4);
    // The one that leaves is whole as long as it is seen.
    expect(strokes()).toEqual(['0%', '0%', '-100%']);
    await goes(1.4, 2);
    expect([strokes(), dots()]).toEqual([
      ['-100%', '0%', '-100%'],
      [0, 1, 0],
    ]);

    await fireEvent.press(button('Précédente'));
    expect(strokes()[0]).toBe('-100%');
    await goes(2, 1);
    expect(strokes()).toEqual(['0%', '-100%']);

    // By a finger, that first only looks at the next page.
    await pagerEvent('scrollBeginDrag', 1);
    await pagerEvent('scroll', 1.4);
    expect(strokes()).toEqual(['0%', '-100%']);
    await goes(1.4, 1);
    await pagerEvent('scrollBeginDrag', 1);
    await goes(1, 2);
    expect(strokes()).toEqual(['-100%', '0%', '-100%']);
  });

  test('The stroke of a page far away waits until it is seen', async () => {
    await render(mode(true, tutorial(6), 4));
    await fireEvent.press(button('Précédente'));
    await fireEvent.press(button('Précédente'));
    await fireEvent.press(button('Précédente'));
    expect(tutorialTitle()).toBe('Étape 2 sur 6');
    // Those passed on the way draw nothing: they are not the one asked for.
    await emptyOnTheWay(4, 2.4);
    expect(strokes()).toEqual(['-100%', '-100%', '-100%']);

    await pagerEvent('scroll', 1.9);
    expect(strokes().filter((stroke) => stroke === '0%')).toHaveLength(1);
    await goes(1.9, 1);
    expect(strokes()).toEqual(['-100%', '0%', '-100%']);
  });

  test('With reduced motion the stroke of a step is whole', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(mode(true, tutorial(3)));
    await next(1);
    await stops(1);

    expect(strokes()).toEqual(['-100%', '0%', '-100%']);
    expect(dots()).toEqual([0, 1, 0]);
    for (const part of screen.getAllByTestId(/^(unrolled|stroke-dot)$/, hidden)) {
      expect(StyleSheet.flatten(part.props.style)).not.toHaveProperty('transitionProperty');
    }
  });
});
