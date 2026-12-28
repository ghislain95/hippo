// The review opened from the scene of Aujourd'hui, under the sea that rises (rising-sea), on the app's
// real routes. jest shows no movement: what is checked is what is there at each moment, what iOS is asked
// for, and what the server receives. The phases by themselves are in `RisingSeaProvider.test.tsx`, the
// drawing in `ui/art/RisingSea.test.tsx`.
import { router } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState, Dimensions, type AppStateStatus } from 'react-native';

import { anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers, type WriteAnswer } from '@/testing/fakeWrites';
import { letSeaPass, openReview } from '@/testing/openReview';
import {
  endOpening,
  endReturn,
  followLink,
  goBack,
  headerTitles,
  inTab,
  pressTab,
  renderApp,
  settle,
  startReturn,
  statusBar,
  styleOf,
  topBar,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { resetSettings, tellSetting } from '@/testing/settings';
import { movements } from '@/ui/motion/movements';

import {
  at,
  cardShown,
  copyWithBlock,
  headerDone,
  MONDAY,
  pressCard,
  requested,
  showReview,
  TITLE,
  today,
} from '../__fixtures__/review';
import { dropCompletionName } from '../hundred/completionName';
import { COVERS_MS, FALLS_MS, risesFor } from './seaClock';

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
/** An iPhone 18 Pro. */
const PHONE = { width: 402, height: 874 };
const RISES = risesFor(PHONE);
const seas = ['far', 'middle', 'near'] as const;

const filed = (title: string): Item => anItem({ title, analyzed_at: at('02:00') });
const [helm, tajine] = [filed('Helm'), filed('Tajine')];
const twoItems = aReview({ items: [helm, tajine], reviewed_until: at('02:00') });

const setWindow = (size: { width: number; height: number; fontScale?: number }) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale: 1, ...size } }));

/** Aujourd'hui, with two items to review, which the server answers, or what is given. */
const showToday = (answer: WriteAnswer | null = writeAnswers.ok(twoItems), options?: AppOptions) =>
  renderApp({
    now: MONDAY,
    content: copyWithBlock({ items: [helm, tajine] }),
    ...options,
    writes: (writes) => void (answer === null ? null : writes.answer(answer)),
  });

const reviewButton = () => today().getByRole('button', { name: /^Faire la revue/ });
/** The finger, and nothing more: no time passes. */
const touch = () => fireEvent.press(reviewButton());

const sea = () => screen.queryByTestId('rising-sea-over', hidden);
/** Where the sea is, as the engine is told; null without any. */
function phase(): 'rises' | 'covers' | 'falls' | null {
  if (sea() === null) {
    return null;
  }
  if (styleOf(screen.getByTestId('rising-sea', hidden)).animationName !== undefined) {
    return 'falls';
  }
  const [{ translateY }] = styleOf(screen.getByTestId('rising-sea-tide', hidden)).transform as [
    { translateY: number },
  ];
  return translateY === 0 ? 'covers' : 'rises';
}

/** The screens of the review in the stack of the tab. */
const reviews = () =>
  screen.root!.queryAll(
    (node) => node.type === 'RNSScreen' && String(node.props.screenId).startsWith('review'),
  );
/** How iOS is asked to show it, or to take it away. */
const slide = () => reviews()[0]!.props.stackAnimation as string;
/** What stands under the sea until iOS shows the review. */
const page = () => screen.queryByTestId('rising-sea-page', hidden);
const surfacing = () => styleOf(screen.getByTestId('surfacing')).animationName ?? null;
/** The review left with every card passed, then opened again under the sea, answered and still covered. */
async function openOnItsLastPage(app: App): Promise<void> {
  await openReview();
  await pressCard('Bien rangé');
  await pressCard('Bien rangé');
  await goBack();
  app.writes.answer(writeAnswers.ok(twoItems));
  await touch();
  await settle(RISES);
  await settle(20);
  expect(today().getByText('Tout est vu')).toBeVisible();
}
const reads = (app: App) => requested(app).filter(([, path]) => path === '/api/review').length;

beforeEach(async () => {
  resetSettings();
  dropCompletionName();
  jest.spyOn(AppState, 'addEventListener');
  await setWindow(PHONE);
});
afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

describe('The sea rises over the whole screen, then leaves the review', () => {
  test('The sea rises, covers the screen, and leaves the review', async () => {
    const app = await showToday();
    expect(phase()).toBeNull();

    await touch();
    expect([phase(), app.pathname()]).toEqual(['rises', '/']);
    await settle(RISES - 1);
    expect([phase(), app.pathname(), reviews().length]).toEqual(['rises', '/', 0]);
    await settle(1);
    expect([phase(), app.pathname(), reviews().length]).toEqual(['covers', '/review', 1]);
    await settle(COVERS_MS);
    expect([phase(), app.pathname()]).toEqual(['falls', '/review']);
    await settle(FALLS_MS);

    expect([phase(), app.pathname(), reviews().length]).toEqual([null, '/review', 1]);
    expect(cardShown()).toBe('Helm');
    // Over everything the app draws: the native bars, the tabs and a message.
    await goBack();
    await touch();
    expect(sea()!.parent!.children.at(-1)).toBe(sea());
    expect(within(sea()!.parent!).getByText(TITLE)).toBeTruthy();
  });

  test('The mascot dives across the sea, once', async () => {
    await showToday();
    const mascot = () => screen.queryAllByTestId('rising-sea-sail', hidden).length;
    const bubbles = () => screen.queryAllByTestId('rising-sea-bubbles', hidden).length;
    expect([mascot(), bubbles()]).toEqual([0, 0]);

    await touch();
    const way = () => styleOf(screen.getByTestId('rising-sea-sail', hidden)).animationName;
    const sails = way();
    for (const ms of [RISES, COVERS_MS]) {
      expect([mascot(), bubbles()]).toEqual([1, 6]);
      await settle(ms);
      // The very same way: another one would start again.
      expect(way()).toBe(sails);
    }
    await settle(FALLS_MS);
    expect([mascot(), bubbles()]).toEqual([0, 0]);
  });

  test('Only « Faire la revue » makes the sea rise', async () => {
    const springBoot = anItem({
      title: 'Spring Boot',
      analyzed_at: at('01:00'),
      read_status: 'in_progress',
      read_progress: 0.42,
      read_progress_at: '2026-12-06T20:00:00Z',
    });
    const app = await showToday(writeAnswers.ok(twoItems), {
      content: { items: [springBoot], lastReviewAt: at('02:00') },
    });
    const scene = within(today().getByTestId('today-scene'));
    await fireEvent.press(scene.getByRole('button', { name: /^Reprendre, / }));
    await settle(0);
    expect([phase(), app.pathname()]).toEqual([null, `/item/${springBoot.id}`]);

    await followLink('/review');
    expect([phase(), app.pathname()]).toEqual([null, '/review']);
  });
});

describe('The sea is that of the hour', () => {
  test('The sea has the colours of the scene', async () => {
    const seen: unknown[] = [];
    for (const [time, themeChoice] of [
      ['09:00', 'light'],
      ['23:00', 'dark'],
    ] as const) {
      await showToday(undefined, { now: `2026-12-07T${time}:00+01:00`, themeChoice });
      const colours = (of: string) =>
        seas.map((name) => styleOf(screen.getByTestId(`${of}-${name}-water`, hidden)).tintColor);
      const scene = colours('wave');
      await touch();
      expect(colours('rising')).toEqual(scene);
      seen.push(...scene);
    }
    expect(new Set(seen).size).toBe(6);
  });

  test.each([
    ['by day', '09:00', 'dark'],
    ['at 23:00', '23:00', 'light'],
  ] as const)('The clock is readable over the sea: %s', async (_, time, scene) => {
    await showToday(undefined, { now: `2026-12-07T${time}:00+01:00`, themeChoice: 'light' });
    expect(statusBar()).toBe(scene);
    await touch();
    expect([phase(), statusBar()]).toEqual(['rises', scene]);
    await settle(RISES - 1);
    expect([phase(), statusBar()]).toEqual(['rises', scene]);
    // The scene is left under it, and the review comes: one colour as long as the sea covers.
    await settle(1);
    expect([phase(), statusBar()]).toEqual(['covers', scene]);
    await settle(20);
    expect([phase(), cardShown(), statusBar()]).toEqual(['covers', 'Helm', scene]);

    await endOpening();
    expect([phase(), statusBar()]).toEqual(['falls', 'dark']);
    await settle(FALLS_MS);
    expect([phase(), statusBar()]).toEqual([null, 'dark']);
  });

  test('the clock of a review that opens on its night waits for the sea to fall', async () => {
    const app = await showToday();
    await openOnItsLastPage(app);
    expect([phase(), statusBar()]).toEqual(['covers', 'dark']);

    await endOpening();
    expect([phase(), statusBar()]).toEqual(['falls', 'light']);
  });
});

describe('Nothing that was left is seen again', () => {
  test("Aujourd'hui is not seen again once the sea has covered it", async () => {
    await showToday();
    await touch();
    await settle(RISES);
    expect(page()).not.toBeNull();
    await settle(COVERS_MS);
    expect([phase(), page()]).toEqual(['falls', expect.anything()]);

    await endOpening();
    expect([phase(), page()]).toEqual(['falls', null]);
    expect(cardShown()).toBe('Helm');
  });
});

describe('The review opens without its slide, and closes with it', () => {
  test('The review gives up its slide for its opening alone', async () => {
    await showToday();
    await touch();
    await settle(RISES);
    expect(slide()).toBe('none');

    await endOpening();
    expect(slide()).toBe('default');
    expect(reviews()[0]!.props.fullScreenSwipeEnabled).toBe('false');
    expect(reviews()[0]!.props.gestureEnabled).not.toBe(false);
    // Nothing else of the bar has changed with it.
    expect(headerTitles()).toContain(TITLE);
    expect(headerDone()).toBeVisible();
  });

  test('should iOS never tell that it is shown, the review has its slide back all the same', async () => {
    await showToday();
    await touch();
    await letSeaPass();

    expect([phase(), slide()]).toEqual([null, 'default']);
  });

  test('The review opened by a link keeps its slide', async () => {
    const drawn: unknown[] = [];
    await showToday();
    await act(async () => {
      const { router } = jest.requireActual<typeof import('expo-router')>('expo-router');
      router.navigate('/review');
    });
    drawn.push(slide());
    await settle();
    await endOpening();
    drawn.push(slide());

    expect(drawn).toEqual(['default', 'default']);
    expect(surfacing()).toBeNull();
  });

  test('The review is left while the sea falls', async () => {
    const app = await showToday();
    await touch();
    await settle(RISES);
    await endOpening();
    expect(phase()).toBe('falls');
    app.writes.answer(writeAnswers.ok(twoItems));

    // By the swipe from the edge, as iOS tells it.
    await startReturn();
    await endReturn();
    expect([phase(), app.pathname(), reviews().length]).toEqual(['falls', '/', 0]);
    await touch();
    await settle(0);
    expect([phase(), app.pathname(), slide()]).toEqual(['falls', '/review', 'default']);
    expect(screen.queryAllByTestId('rising-sea', hidden)).toHaveLength(1);

    // The sea ends in its own time, over the review opened again.
    await settle(FALLS_MS);
    expect([phase(), cardShown(), surfacing()]).toEqual([null, 'Helm', null]);
    expect(reads(app)).toBe(2);
  });

  test('A review completed by a hundredth item closes with its slide', async () => {
    const app = await showToday();
    await touch();
    await settle(RISES);
    await endOpening();
    await settle(FALLS_MS);

    app.writes.answer(writeAnswers.ok({ last_review_at: at('02:00'), hundred: 100 }));
    await fireEvent.press(headerDone()!);
    await settle(movements.flood.duration);
    // Its bar has gone under the ink, and what it asks for its way back is still there.
    expect(topBar('today').title).toBe('');
    expect(slide()).toBe('default');
  });
});

describe('Nothing holds the sea up', () => {
  test('A late answer does not hold the sea', async () => {
    const app = await showToday(null);
    const { answer, release } = app.writes.hold();
    app.writes.answer(answer);
    await touch();
    await settle(RISES);
    await endOpening();
    // The review is there, without its cards: nothing stands between the sea and it.
    expect([phase(), page()]).toEqual(['covers', null]);
    await settle(COVERS_MS - 51);
    expect(phase()).toBe('covers');
    await settle(1);
    expect(phase()).toBe('falls');
    const waits = () => today().queryByLabelText('Chargement de la revue…');
    expect(waits()).toBeVisible();

    await settle(FALLS_MS);
    expect([phase(), waits()]).toEqual([null, expect.anything()]);
    await settle(1_700);
    release(writeAnswers.ok(twoItems));
    await settle();
    expect([cardShown(), waits()]).toEqual(['Helm', null]);
  });

  test('An answer that is there lets the sea fall sooner', async () => {
    await showToday();
    await touch();
    await settle(RISES);
    await settle(20);
    expect(phase()).toBe('covers');

    await endOpening();
    expect(phase()).toBe('falls');
    await settle(FALLS_MS);
    expect([phase(), cardShown()]).toEqual([null, 'Helm']);
  });

  test.each([
    ['any network', 'Pas de réseau', writeAnswers.noAnswer()],
    ['a right token', 'Accès refusé', writeAnswers.problem(401)],
  ])('Without the server the sea falls on what the review says: %s', async (_, said, answer) => {
    await showToday(answer);
    await touch();
    await settle(RISES);
    await endOpening();

    // It has nothing to wait for.
    expect(phase()).toBe('falls');
    await settle(FALLS_MS);
    expect(phase()).toBeNull();
    expect(today().getByText(said)).toBeVisible();
    expect(today().getByRole('button', { name: 'Réessayer' })).toBeVisible();
  });

  test.each([
    ['rises', [], ['covers', 'falls', null]],
    ['covers', [RISES], ['falls', null]],
    ['falls', [RISES, COVERS_MS], [null]],
  ] as const)(
    'An app put aside is found on the review: as the sea %s',
    async (at, before, then) => {
      const app = await showToday();
      const appBecomes = (state: AppStateStatus) =>
        act(async () => {
          jest.replaceProperty(AppState, 'currentState', state);
          jest
            .mocked(AppState.addEventListener)
            .mock.calls.forEach(([type, listener]) => type === 'change' && listener(state));
        });
      await touch();
      for (const ms of before) {
        await settle(ms);
      }
      expect(phase()).toBe(at);

      // Aside for a minute then, and again at each phase that is left: every timer due, those of the review
      // too, is given before anything is drawn, as when the app wakes.
      for (const next of then) {
        await appBecomes('background');
        await settle(60_000);
        await appBecomes('active');
        expect(phase()).toBe(next);
      }
      expect([app.pathname(), cardShown(), slide()]).toEqual(['/review', 'Helm', 'default']);
    },
  );
});

describe('The sea opens one review, or none', () => {
  test('A second touch opens one review', async () => {
    const app = await showToday();
    await touch();
    await touch();
    await settle(100);
    await touch();
    expect(screen.queryAllByTestId('rising-sea', hidden)).toHaveLength(1);
    await letSeaPass();

    expect([reads(app), reviews().length, phase()]).toEqual([1, 1, null]);
    await goBack();
    expect([app.pathname(), reviews().length]).toEqual(['/', 0]);
  });

  test.each([
    ['an item', (app: App) => followLink(`/item/${helm.id}`).then(() => app)],
    ['another tab', (app: App) => pressTab('library').then(() => app)],
    ['a sheet', (app: App) => followLink('/settings').then(() => app)],
  ])('Another screen came while the sea rose: %s', async (_, comes) => {
    const app = await showToday(writeAnswers.never());
    await touch();
    await settle(100);
    await comes(app);
    const came = app.pathname();
    expect([came === '/', phase()]).toEqual([false, 'rises']);
    await settle(RISES);

    expect([phase(), app.pathname(), reviews().length]).toEqual(['falls', came, 0]);
    expect(page()).toBeNull();
    await settle(FALLS_MS);
    expect([phase(), app.pathname(), reviews().length]).toEqual([null, came, 0]);
    expect(app.writes.requests.map(({ aborted }) => aborted)).toEqual([true]);
  });

  test('A screen that comes over the review while the sea covers is what the sea falls on', async () => {
    const app = await showToday();
    await touch();
    await settle(RISES);
    expect([phase(), page()]).toEqual(['covers', expect.anything()]);
    await followLink(`/item/${helm.id}`);

    // iOS has not told that it shows either: the item is not hidden until the sea is gone.
    // The sea still falls in its time.
    expect([app.pathname(), page(), phase()]).toEqual([`/item/${helm.id}`, null, 'covers']);
    await settle(COVERS_MS);
    expect([phase(), sea()!.props.pointerEvents]).toEqual(['falls', 'none']);
    await settle(FALLS_MS);
    expect([phase(), app.pathname()]).toEqual([null, `/item/${helm.id}`]);
    // The review is under it, as it opens.
    await goBack();
    expect([app.pathname(), cardShown()]).toEqual(['/review', 'Helm']);
  });

  test("A review taken away while the sea covers leaves Aujourd'hui seen, and touched", async () => {
    const app = await showToday();
    await touch();
    await settle(RISES);
    expect([phase(), app.pathname()]).toEqual(['covers', '/review']);
    // What the notification of the morning does (`MorningNotifications`).
    await act(async () => router.dismissTo('/'));

    expect([app.pathname(), reviews().length, page() === null]).toEqual(['/', 0, true]);
    await settle(COVERS_MS);
    expect([phase(), sea()!.props.pointerEvents]).toEqual(['falls', 'none']);
  });

  test('A sync that empties the scene does not stop the review', async () => {
    const app = await showToday();
    await touch();
    app.server.answer(answers.page(lastPage({ lastReviewAt: at('03:00') }, 'T9')));
    await act(() => app.engine.sync());
    await settle(300);
    expect(today().queryByRole('button', { name: /^Faire la revue/ })).toBeNull();
    expect([phase(), app.pathname()]).toEqual(['rises', '/']);
    await letSeaPass();

    expect([phase(), app.pathname(), cardShown()]).toEqual([null, '/review', 'Helm']);
  });
});

describe('The cards come up out of the water, and answer at once', () => {
  test('The cards come up with the sea that falls', async () => {
    await showToday();
    await touch();
    await settle(RISES);
    await settle(20);
    // Hidden by the sea, they wait for it to go down.
    expect([phase(), cardShown(), surfacing()]).toEqual(['covers', 'Helm', null]);

    await endOpening();
    expect(phase()).toBe('falls');
    const comes = surfacing();
    expect(comes).toMatchObject({ from: { transform: [{ translateY: 240 }] } });
    await pressCard('Bien rangé');
    await settle(FALLS_MS);
    // The very same: the next card is at its place in the pile, which does not come up again.
    expect([cardShown(), phase()]).toEqual(['Tajine', null]);
    expect(surfacing()).toBe(comes);
  });

  test('when iOS is late, the cards still come up with the sea', async () => {
    await showToday();
    await touch();
    await settle(RISES);
    await settle(COVERS_MS - 1);
    expect(surfacing()).toBeNull();
    await settle(1);

    expect([phase(), surfacing()]).toEqual(['falls', expect.anything()]);
  });

  test('A review whose cards are all passed has nothing that comes up', async () => {
    const app = await showToday();
    await openOnItsLastPage(app);
    await endOpening();

    expect([phase(), surfacing()]).toEqual(['falls', null]);
  });

  test('A card is passed while the sea still falls', async () => {
    await showToday();
    await touch();
    await settle(RISES);
    await endOpening();
    expect([phase(), sea()!.props.pointerEvents]).toEqual(['falls', 'none']);
    await pressCard('Bien rangé');

    expect([phase(), cardShown()]).toEqual(['falls', 'Tajine']);
  });

  test('Cards that come after the sea are simply there', async () => {
    const app = await showToday(null);
    const { answer, release } = app.writes.hold();
    app.writes.answer(answer);
    await touch();
    await letSeaPass();
    await settle(1_700);
    release(writeAnswers.ok(twoItems));
    await settle();

    expect([cardShown(), surfacing()]).toEqual(['Helm', null]);
  });
});

test('the place of the cards is that of what brings them up, plus theirs in it', async () => {
  await showReview(twoItems, { content: copyWithBlock({ items: [helm, tajine] }) });
  const layOut = (testID: string, y: number) =>
    fireEvent(screen.getByTestId(testID), 'layout', {
      nativeEvent: { layout: { x: 0, y, width: 370, height: 640 } },
    });
  // The row of the categories needs room under the cards: it goes when they start too low.
  const row = () => screen.queryByTestId('category-dock', hidden) !== null;
  await layOut('card-deck', 0);
  expect(row()).toBe(true);
  for (const [surfacingAt, deckAt] of [
    [400, 0],
    [0, 400],
    [200, 200],
  ] as const) {
    await layOut('surfacing', surfacingAt);
    await layOut('card-deck', deckAt);
    expect(row()).toBe(false);
  }
  await layOut('card-deck', 0);
  await layOut('surfacing', 200);
  expect(row()).toBe(true);
});

describe('Without movement, the review opens as before', () => {
  test.each([
    ['With reduced motion the review opens at once', 'reduceMotionChanged'],
    ['With VoiceOver the review opens at once', 'screenReaderChanged'],
  ] as const)('%s', async (_, setting) => {
    const app = await showToday();
    await act(async () => tellSetting(setting, true));
    await touch();
    // Neither a read before the review, nor a sea.
    expect([phase(), app.pathname(), slide()]).toEqual([null, '/review', 'default']);
    await settle();

    expect([phase(), cardShown(), surfacing(), slide()]).toEqual([null, 'Helm', null, 'default']);
    expect(reads(app)).toBe(1);
  });

  test('Reduced motion turned on while the sea is up', async () => {
    const app = await showToday();
    await touch();
    await settle(100);
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await act(async () => tellSetting('reduceMotionChanged', true));
    await letSeaPass();

    expect([phase(), app.pathname(), cardShown()]).toEqual([null, '/review', 'Helm']);
  });
});

describe('The review is read from the touch on', () => {
  test('The review is read while the sea rises', async () => {
    const app = await showToday(null);
    const { answer, release } = app.writes.hold();
    app.writes.answer(answer);
    const syncs = app.server.requests.length;
    await touch();
    await settle(0);
    expect([reads(app), app.pathname()]).toEqual([1, '/']);
    // The sync is asked by the review, as before.
    expect(app.server.requests).toHaveLength(syncs);
    await letSeaPass();
    release(writeAnswers.ok(twoItems));
    await settle();

    expect([reads(app), app.pathname(), cardShown()]).toEqual([1, '/review', 'Helm']);
    expect(app.writes.requests[0]?.aborted).toBe(false);
    expect(app.server.requests).toHaveLength(syncs + 1);
  });

  test('A review read but not opened is not kept', async () => {
    const app = await showToday(writeAnswers.ok(aReview({ items: [helm] })));
    await touch();
    await settle(100);
    expect(reads(app)).toBe(1);
    await followLink(`/item/${tajine.id}`);
    await letSeaPass();
    await goBack();
    expect(app.pathname()).toBe('/');

    app.writes.answer(writeAnswers.ok(aReview({ items: [tajine] })));
    await touch();
    const seen: (string | null)[] = [];
    for (const ms of [RISES, 10, COVERS_MS, FALLS_MS]) {
      await settle(ms);
      seen.push(screen.queryByTestId('review-card', hidden) === null ? null : cardShown());
    }
    expect(reads(app)).toBe(2);
    expect(seen).not.toContain('Helm');
    expect(seen.at(-1)).toBe('Tajine');
  });

  test('The sea holds the review for less than half a second', async () => {
    for (const size of [
      { width: 375, height: 667 },
      { width: 440, height: 956 },
    ]) {
      await setWindow(size);
      const app = await showToday();
      await touch();
      await settle(0);
      expect([reads(app), app.pathname()]).toEqual([1, '/']);
      await settle(499);
      expect(app.pathname()).toBe('/review');
    }
  });
});

test('The mascot of the sea is alone once the sea covers', async () => {
  const mascots = (root = screen.root!) =>
    root.queryAll((node) => node.props.testID === 'mascot-drawing');
  for (const fontScale of [1, 3.12]) {
    await setWindow({ ...PHONE, fontScale });
    await showToday();
    const before = mascots().length;
    await touch();
    expect([mascots().length, mascots(sea()!).length]).toEqual([before + 1, 1]);
    await settle(RISES);
    // Whatever is under the sea is behind it: it is drawn last, whole and over the window.
    expect([phase(), mascots(sea()!).length]).toEqual(['covers', 1]);
    expect(sea()!.parent!.children.at(-1)).toBe(sea());
    await letSeaPass();

    expect(phase()).toBeNull();
    expect(mascots(screen.getByTestId('review-screen'))).toEqual([]);
    expect(inTab('today').getByTestId('review-card')).toBeVisible();
  }
});

test('a review shown by a link while the sea rises is read once more by nobody', async () => {
  const app = await showToday();
  await touch();
  await settle(100);
  await followLink('/review');
  await letSeaPass();

  expect([phase(), app.pathname(), reviews().length, reads(app)]).toEqual([null, '/review', 1, 1]);
  await goBack();
  expect(app.pathname()).toBe('/');
});
