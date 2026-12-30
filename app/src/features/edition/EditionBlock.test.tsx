// The edition block of Aujourd'hui (edition-screen, today; news-today design D6, D7): which edition
// it shows, « J'ai terminé », and the previous mornings. On the app's real routes and a real copy.
import { act } from 'expo-router/testing-library';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';

import {
  anEdition,
  anItem,
  titleOfDay,
  type Edition,
  type EditionStory,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { heldEditions } from '@/features/offline/editions';
import { at as at7, TITLE as REVIEW } from '@/features/review/__fixtures__/review';
import { turnTo } from '@/testing/cards';
import { phoneInTokyo } from '@/testing/phoneInUtc';
import {
  chooseInMenu,
  goBack,
  press,
  pressTab,
  renderApp,
  scrollCommands,
  setHeaderHeight,
  settle,
  styleOf,
  textOf,
  topTitle,
  within,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  aStory,
  DAY,
  focused,
  hasDot,
  inOrder,
  marksSent,
  MORNING,
  setFontScale,
  showEdition,
  stories,
  story,
  storyTitles,
  textsShown,
  today,
  top,
} from './__fixtures__/edition';

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const READ_AT = '2026-12-16T05:50:00Z';
/** A next step of a followed event. */
const aStep = (title: string) =>
  aStory(title, {
    follow: { id: 'F1', since: '2026-12-13', previous: null },
  });
const LATE = "L'édition de ce matin n'est pas encore arrivée.";
const AWAITED = "L'édition de ce matin arrive vers 6\u00a0h\u00a015. En attendant, celle d'hier.";
const NONE = "Pas d'édition aujourd'hui.";
const PAST = 'Matins précédents';
const DONE = "J'ai terminé";
const GONE = "Cette édition n'est plus disponible.";

const done = () => today().getByRole('button', { name: DONE });
const readLine = (name = 'Édition du matin lue') => today().getByRole('button', { name });

/** Aujourd'hui as a later launch shows it, its copy made on another day. */
async function shownAt(now: string, editions: Edition[], syncedAt = now, options: AppOptions = {}) {
  return showEdition(editions, { now, syncedAt, ...options });
}

describe("« J'ai terminé » alone makes the edition read", () => {
  test.each([
    ['animated', false],
    ['at once with reduced motion', true],
  ])('The readings move up once the edition is finished, %s', async (_name, reduced) => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(reduced);
    const app = await showEdition(
      { general: stories(3) },
      { content: { items: [anItem({ title: 'Élément 1' })] } },
    );
    // Its large title folds while the reader goes down; the top is where it is unfolded.
    await setHeaderHeight(168);
    await setHeaderHeight(116);
    scrollCommands();

    await press(done());

    expect(readLine()).toBeVisible();
    expect(storyTitles()).toEqual([]);
    expect(today().queryByText(DONE)).toBeNull();
    const drawn = textsShown();
    expect(drawn.slice(drawn.indexOf('Édition du matin lue') + 1).slice(0, 2)).toEqual([
      'Régler ta veille',
      'À lire',
    ]);
    expect(scrollCommands()).toEqual([{ y: -168, animated: !reduced }]);
    expect(today().getByTestId('today-screen').props.scrollToOverflowEnabled).toBe(true);
    await settle();
    expect(readLine()).toBeVisible();
    // The copy then tells it read: the screen is there already.
    expect(scrollCommands()).toEqual([]);
    // An animated return unfolds the title on its way; a jump settles after it.
    await setHeaderHeight(168);
    expect(scrollCommands()).toEqual(reduced ? [{ y: -168, animated: false }] : []);
    expect(marksSent(app)).toEqual([['PUT', `/api/editions/${DAY}/read`]]);
  });

  test('the top follows a smaller text size, whose title is less tall', async () => {
    await setFontScale(2);
    await showEdition({ general: stories(1) });
    await setHeaderHeight(190);
    await setFontScale(1);
    await setHeaderHeight(168);
    await setHeaderHeight(116);
    scrollCommands();

    await press(done());

    expect(scrollCommands()).toEqual([{ y: -168, animated: true }]);
  });

  test('Reaching the end does not make the edition read', async () => {
    const app = await showEdition({ general: stories(3) });
    for (const title of storyTitles()) {
      await press(story(title));
      expect(top().getByRole('header', { name: title })).toBeVisible();
      if (title === 'Actualité 3') {
        await turnTo(4);
        expect(top().getByRole('header', { name: "C'est tout pour ce matin" })).toBeVisible();
      }
      await goBack();
    }
    const { fireEvent } = jest.requireActual<typeof import('expo-router/testing-library')>(
      'expo-router/testing-library',
    );
    await fireEvent.scroll(today().getByTestId('today-screen'), {
      nativeEvent: {
        contentOffset: { x: 0, y: 2000 },
        contentSize: { width: 400, height: 2800 },
        layoutMeasurement: { width: 400, height: 800 },
      },
    });
    await pressTab('library');
    await settle();
    await pressTab('today');
    await settle();

    expect(storyTitles().map(hasDot)).toEqual([false, false, false]);
    expect(done()).toBeVisible();
    expect(storyTitles()).toHaveLength(3);
    expect(await heldEditions(app.db)).toMatchObject([{ read: false }]);
    expect(marksSent(app).filter(([method]) => method === 'PUT')).toEqual([]);
  });

  test('Finishing reads the unread events', async () => {
    await showEdition({ general: stories(3) });

    await press(done());
    await press(readLine());

    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2', 'Actualité 3']);
    expect(['Actualité 1', 'Actualité 2', 'Actualité 3'].map(hasDot)).toEqual([
      false,
      false,
      false,
    ]);
  });

  test('An edition read on the other iPhone is one line', async () => {
    const app = await showEdition({ general: stories(2) });
    expect(storyTitles()).toHaveLength(2);
    await setHeaderHeight(168);
    scrollCommands();

    app.server.editions.kept = app.server.editions.kept.map((e) => ({ ...e, read_at: READ_AT }));
    await app.syncs({});

    expect(readLine()).toBeVisible();
    expect(storyTitles()).toEqual([]);
    // Nobody pressed anything here: at once, and VoiceOver stays where it is.
    expect(scrollCommands()).toEqual([{ y: -168, animated: false }]);
    expect(focused()).toEqual([]);
  });

  test('An edition read can be opened again', async () => {
    const app = await showEdition({ general: stories(2), read_at: READ_AT });
    expect(readLine()).toBeCollapsed();
    expect(storyTitles()).toEqual([]);

    await press(readLine());
    expect(readLine()).toBeExpanded();
    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2']);
    expect(today().queryByText(DONE)).toBeNull();
    await press(readLine());

    expect(storyTitles()).toEqual([]);
    expect(marksSent(app)).toEqual([]);
  });

  test('an edition read before the opening does not take the focus', async () => {
    await showEdition({ general: stories(1), read_at: READ_AT });
    await settle();
    expect(readLine()).toBeVisible();
    expect(focused()).toEqual([]);
  });

  test('The end of the reading is told once', async () => {
    const announced = jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear();
    await showEdition({ general: stories(1) });

    await press(done());
    await settle();

    expect(focused()).toEqual(['Édition du matin lue']);
    // Its line says it: announced too, it would be read twice.
    expect(announced).not.toHaveBeenCalled();
  });

  test('the edition is folded before it is kept', async () => {
    await showEdition(
      { general: stories(1) },
      { openQueue: async (db) => ({ ...db, write: () => new Promise<never>(() => undefined) }) },
    );

    await press(done());

    expect(readLine()).toBeVisible();
    expect(storyTitles()).toEqual([]);
  });

  test('the folded line is tall enough', async () => {
    await showEdition({ general: stories(1), read_at: READ_AT });

    expect(Number(styleOf(readLine()).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
  });

  test('an edition that cannot be kept as read is shown again', async () => {
    await showEdition(
      { general: stories(1) },
      {
        openQueue: async (db) => ({
          ...db,
          write: () => Promise.reject(new Error('Injected failure')),
        }),
      },
    );

    await press(done());
    await settle();

    expect(done()).toBeVisible();
  });
});

describe('The screen says what it knows of the edition of the day', () => {
  /** The line above the edition of yesterday, and the one of the day when it is alone. */
  const above = (text: string) => inOrder(text.replaceAll('\u00a0', ' '), "L'édition d'hier");

  test('Midnight does not take the edition away', async () => {
    const app = await shownAt('2026-12-16T23:59:00+01:00', [
      anEdition(DAY, { general: stories(2) }),
    ]);
    expect(today().getByText("L'édition du matin")).toBeVisible();
    scrollCommands();

    await settle(60_000);

    expect(today().getByText("L'édition d'hier")).toBeVisible();
    expect(today().getByText("Fin de l'édition")).toBeVisible();
    expect(today().queryByText("C'est tout pour ce matin")).toBeNull();
    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2']);
    expect(scrollCommands()).toEqual([]);
    await press(done());
    await settle();
    expect(readLine("Édition d'hier lue")).toBeVisible();
    expect(marksSent(app)).toEqual([['PUT', `/api/editions/${DAY}/read`]]);
  });

  test("From five o'clock the new edition is awaited", async () => {
    const held = [anEdition('2026-12-15'), anEdition('2026-12-14')];
    for (const [time, line] of [
      ['04:59', null],
      ['05:00', AWAITED],
      ['06:15', LATE],
    ] as const) {
      await shownAt(`2026-12-16T${time}:00+01:00`, held);

      expect(today().getByText("L'édition d'hier")).toBeVisible();
      for (const text of [AWAITED, LATE, NONE]) {
        expect(textsShown().includes(text)).toBe(text === line);
      }
      if (line !== null) {
        expect(above(line)).toBe(true);
      }
      expect(today().getByRole('button', { name: PAST })).toBeVisible();
    }
  });

  test('an app that comes back after five o’clock awaits the new edition above yesterday’s', async () => {
    const listeners: ((state: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener as (state: AppStateStatus) => void);
      return { remove: () => undefined };
    });
    await shownAt('2026-12-16T04:30:00+01:00', [anEdition('2026-12-15')]);
    expect(today().getByText("L'édition d'hier")).toBeVisible();
    expect(today().queryByText(AWAITED)).toBeNull();
    await setHeaderHeight(168);
    scrollCommands();

    jest.setSystemTime(at('2026-12-16T05:30:00+01:00'));
    await act(async () => listeners.forEach((listener) => listener('active')));
    await settle();

    expect(above(AWAITED)).toBe(true);
    // The same edition: the screen stays where it is.
    expect(scrollCommands()).toEqual([]);
  });

  test('An unreachable server does not say there is no edition', async () => {
    await shownAt(
      '2026-12-16T15:00:00+01:00',
      [anEdition('2026-12-14')],
      '2026-12-14T15:00:00+01:00',
    );

    expect(today().getByText(LATE)).toBeVisible();
    expect(today().queryByText(/^L'édition (d'hier|du matin)$/)).toBeNull();
    expect(today().getByRole('button', { name: PAST })).toBeVisible();
    expect(today().getByText(/^Hors ligne/)).toBeVisible();
  });

  test('A day without edition says so after noon', async () => {
    const app = await shownAt('2026-12-16T11:50:00+01:00', [anEdition('2026-12-15')]);
    await app.syncs({});
    expect(above(LATE)).toBe(true);

    app.clock.ms = at('2026-12-16T12:10:00+01:00');
    await app.syncs({});

    expect(above(NONE)).toBe(true);
  });

  test("Yesterday's edition leaves at the end of the day", async () => {
    await shownAt('2026-12-17T00:01:00+01:00', [anEdition('2026-12-15')]);

    expect(today().queryByText(/^L'édition (d'hier|du matin)$/)).toBeNull();
    // Before 05:00, nothing is said of the edition of the day (RG-122).
    expect(today().queryByText(/^L'édition de ce matin/)).toBeNull();
    expect(storyTitles()).toEqual([]);
    await press(today().getByRole('button', { name: PAST }));
    expect(top().getByRole('button', { name: /^Mardi 15 décembre/ })).toBeVisible();
  });

  test('The day of the edition is the one of Paris', async () => {
    phoneInTokyo();
    // 08:00 in Tokyo on 17 December is midnight in Paris.
    await shownAt('2026-12-17T08:00:00+09:00', [anEdition(DAY)]);

    expect(today().getByText('Jeudi 17 décembre')).toBeVisible();
    expect(today().getByText("L'édition d'hier")).toBeVisible();
    for (const text of [AWAITED, LATE, NONE]) {
      expect(today().queryByText(text)).toBeNull();
    }
  });

  test('Without any edition nothing is shown', async () => {
    const nothing = () => {
      expect(today().queryByText(/édition|Matins/i)).toBeNull();
      expect(today().queryByTestId('edition')).toBeNull();
    };
    await renderApp({
      now: MORNING,
      content: {},
      server: (server) => server.editions.answer('list', answers.status(404)),
    });
    nothing();

    const app = await renderApp({ now: '2026-12-16T15:00:00+01:00', content: {} });
    await app.syncs({});
    nothing();
  });
});

describe('Another edition brings the screen back to its top', () => {
  test('An edition made again starts folded, at the top', async () => {
    const app = await showEdition({ general: stories(9) });
    await press(today().getByRole('button', { name: 'Voir les 3 autres' }));
    expect(storyTitles()).toHaveLength(9);
    await setHeaderHeight(168);
    scrollCommands();

    app.server.editions.kept = [
      anEdition(DAY, { general: stories(9), made_at: '2026-12-16T05:40:00Z' }),
    ];
    await app.syncs({});

    expect(storyTitles()).toHaveLength(6);
    expect(today().getByRole('button', { name: 'Voir les 3 autres' })).toBeVisible();
    expect(scrollCommands()).toEqual([{ y: -168, animated: false }]);
    // Its title was unfolded: nothing waits to settle.
    await setHeaderHeight(116);
    await setHeaderHeight(168);
    expect(scrollCommands()).toEqual([]);
  });

  test('a jump from a folded title settles once iOS unfolds it, and only then', async () => {
    const app = await showEdition({ general: stories(2) });
    await setHeaderHeight(168);
    await setHeaderHeight(116);
    scrollCommands();

    app.server.editions.kept = [anEdition(DAY, { read_at: READ_AT })];
    await app.syncs({});
    expect(scrollCommands()).toEqual([{ y: -168, animated: false }]);

    // iOS moves the content down by the height the title takes back.
    await setHeaderHeight(168);
    expect(scrollCommands()).toEqual([{ y: -168, animated: false }]);

    await setHeaderHeight(116);
    await setHeaderHeight(168);
    expect(scrollCommands()).toEqual([]);
  });

  test('The edition of the next day takes the place of the one shown', async () => {
    const app = await shownAt('2026-12-16T06:00:00+01:00', [anEdition('2026-12-15')]);
    expect(today().getByText("L'édition d'hier")).toBeVisible();
    await setHeaderHeight(168);
    scrollCommands();

    app.clock.ms = at('2026-12-16T06:20:00+01:00');
    app.server.editions.kept = [anEdition('2026-12-15'), anEdition(DAY)];
    await app.syncs({});

    expect(today().getByText("L'édition du matin")).toBeVisible();
    expect(today().queryByText("L'édition d'hier")).toBeNull();
    expect(scrollCommands()).toEqual([{ y: -168, animated: false }]);
  });

  test('The same edition leaves the screen where it is', async () => {
    const app = await shownAt('2026-12-15T23:59:00+01:00', [anEdition('2026-12-15')]);
    expect(today().getByText("L'édition du matin")).toBeVisible();
    scrollCommands();

    await settle(60_000);
    expect(today().getByText("L'édition d'hier")).toBeVisible();
    await app.syncs({ items: [anItem({ title: 'Élément 1' })] });
    expect(today().getByText('À lire')).toBeVisible();

    expect(today().getByText(titleOfDay('2026-12-15'))).toBeVisible();
    expect(scrollCommands()).toEqual([]);
  });

  test('an edition that arrives where there was none leaves the screen where it is', async () => {
    const app = await showEdition([anEdition('2026-12-14')]);
    expect(today().getByText(LATE)).toBeVisible();
    scrollCommands();

    app.server.editions.kept = [anEdition('2026-12-14'), anEdition(DAY)];
    await app.syncs({});

    expect(today().getByText("L'édition du matin")).toBeVisible();
    expect(scrollCommands()).toEqual([]);
  });
});

describe('An edition that cannot be read does not break the screens', () => {
  /** A copy filled by a build that checked less. */
  const malformed: AppOptions = {
    openDb: async (db) => {
      const body = JSON.stringify(anEdition(DAY, { general: [null as unknown as EditionStory] }));
      await db.write((tx) => tx.run('UPDATE editions SET body = ?', [body]));
      return db;
    },
  };

  test("A malformed edition of the copy is not available in Aujourd'hui", async () => {
    await showEdition([anEdition(DAY)], {
      ...malformed,
      content: { items: [anItem({ title: 'Élément 1' })] },
    });

    expect(inOrder(GONE, 'À lire')).toBe(true);
    expect(today().queryByText(DONE)).toBeNull();
  });

  test('A malformed edition of the copy is not available on its own screen', async () => {
    await showEdition([anEdition(DAY)], { ...malformed, initialUrl: `/editions/${DAY}` });

    expect(top().getByText(GONE)).toBeVisible();
  });
});

describe('Nothing is said of an edition while it is being read in the copy', () => {
  /** The copy, whose editions are read only once released. */
  const heldReads = () => {
    let release = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    const options: AppOptions = {
      openDb: async (db) => ({
        ...db,
        first: async (sql, params) => {
          if (sql.startsWith('SELECT read, body')) {
            await released;
          }
          return db.first(sql, params);
        },
      }),
    };
    return { options, release };
  };

  test("Aujourd'hui does not say « Rien à lire » meanwhile", async () => {
    const { options, release } = heldReads();
    await showEdition({ general: stories(1) }, options);
    expect(today().queryByText('Rien à lire')).toBeNull();
    expect(today().queryByTestId('edition')).toBeNull();

    release();
    await settle();

    expect(storyTitles()).toEqual(['Actualité 1']);
    expect(today().queryByText('Rien à lire')).toBeNull();
  });

  test("editions that cannot be read leave Aujourd'hui its « Rien à lire »", async () => {
    await showEdition(
      { general: stories(1) },
      {
        openDb: async (db) => ({
          ...db,
          first: (sql, params) =>
            sql.startsWith('SELECT read, body')
              ? Promise.reject(new Error('Injected failure'))
              : db.first(sql, params),
        }),
      },
    );

    expect(today().getByText('Rien à lire')).toBeVisible();
  });

  test('a previous morning is not said to be gone meanwhile', async () => {
    const { options, release } = heldReads();
    await showEdition([anEdition('2026-12-15')], {
      ...options,
      initialUrl: '/editions/2026-12-15',
    });
    expect(top().queryByText(GONE)).toBeNull();

    release();
    await settle();

    expect(top().getByText(titleOfDay('2026-12-15'))).toBeVisible();
  });
});

describe('The edition comes between the review and what there is to read', () => {
  test("Aujourd'hui is in order", async () => {
    const app = await showEdition(
      { general: stories(1) },
      {
        content: {
          lastReviewAt: at7('00:00'),
          items: [
            anItem({ title: 'Élément 1', analyzed_at: at7('02:00') }),
            anItem({ title: 'Élément 2', read_status: 'in_progress', read_progress: 0.4 }),
          ],
        },
        writes: (writes) => {
          writes.networkOff = true;
        },
      },
    );
    await act(() =>
      app.engine.capture({
        kind: 'link',
        url: 'https://exemple.test',
        userNote: '',
        isPrivate: false,
      }),
    );
    await settle();

    expect(
      inOrder(REVIEW, 'À envoyer · 1', "L'édition du matin", 'Reprendre la lecture', 'À lire'),
    ).toBe(true);
  });
});

describe('The edition leads to the page of the watch', () => {
  const open = async () => {
    await press(today().getByRole('button', { name: 'Régler ta veille' }));
    await settle();
  };

  test('The line under the edition opens the page', async () => {
    const app = await showEdition({ general: stories(1) });

    await open();
    expect(app.pathname()).toBe('/news');
    expect(topTitle('today')).toBe('Ta veille');
    await goBack();
    expect(app.pathname()).toBe('/');

    await press(done());
    await open();
    expect(app.pathname()).toBe('/news');
    await goBack();
    expect(readLine()).toBeVisible();
  });

  test('it is there when there is no edition to show, but not before any', async () => {
    await shownAt('2026-12-16T09:00:00+01:00', [anEdition('2026-12-15')]);
    expect(today().getByText(LATE)).toBeVisible();
    expect(today().getByText('Régler ta veille')).toBeVisible();
    await tearDown();

    await showEdition([]);
    expect(today().queryByText('Régler ta veille')).toBeNull();
  });
});

describe('Nothing to read is said without filling', () => {
  test('An edition to read is something to read', async () => {
    await showEdition({ general: stories(1) });
    expect(today().queryByText('Rien à lire')).toBeNull();

    await press(done());
    await settle();

    expect(inOrder('Édition du matin lue', 'Rien à lire')).toBe(true);
  });

  test('an empty edition is nothing to read', async () => {
    await showEdition({ general: [], tech: [] });

    expect(inOrder('Un jour calme : rien à raconter.', 'Rien à lire')).toBe(true);
  });
});

describe('The previous mornings stay readable', () => {
  test('A previous morning is read offline', async () => {
    const app = await showEdition([
      anEdition(DAY),
      anEdition('2026-12-15', { general: stories(2), read_at: READ_AT }),
      anEdition('2026-12-13', { general: [], tech: [] }),
    ]);

    await press(today().getByRole('button', { name: PAST }));
    expect(app.pathname()).toBe('/editions');
    expect(topTitle('today')).toBe(PAST);
    expect(
      top()
        .getAllByTestId('past-morning')
        .map((row) => row.props.accessibilityLabel),
    ).toEqual([
      'Mardi 15 décembre, Actualité 1, 2 événements, lue',
      'Dimanche 13 décembre, Aucun événement',
    ]);

    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
    expect(app.pathname()).toBe('/editions/2026-12-15');
    expect(topTitle('today')).toBe('Mardi 15 décembre');
    expect(top().getByText("Fin de l'édition")).toBeVisible();
    expect(top().queryByText(DONE)).toBeNull();
    expect(top().queryByText(/^Prochaine édition/)).toBeNull();
    await press(top().getByRole('button', { name: /^Actualité 2/ }));
    expect(app.pathname()).toBe('/editions/2026-12-15/2');
    expect(top().getByRole('header', { name: 'Actualité 2' })).toBeVisible();
    expect(top().getByText('Phrase de Actualité 2.')).toBeVisible();
    expect(top().getByRole('button', { name: 'Octet' })).toBeVisible();

    await goBack();
    expect(app.pathname()).toBe('/editions/2026-12-15');
    await goBack();
    await press(top().getByRole('button', { name: /^Dimanche 13 décembre/ }));
    expect(top().getByText('Un jour calme : rien à raconter.')).toBeVisible();
    expect(marksSent(app)).toEqual([]);
  });

  test('A dawn says what the morning was', async () => {
    await showEdition([
      anEdition(DAY),
      anEdition('2026-12-15', {
        // A next step comes before on the page: it is not the main event.
        followed: [aStep('Corval')],
        general: [aStory('Le pont ferme'), ...stories(4)],
      }),
      anEdition('2026-12-14', { general: stories(6, 'Hier'), read_at: READ_AT }),
    ]);

    await press(today().getByRole('button', { name: PAST }));

    const [unread, read] = top().getAllByTestId('past-morning');
    expect(top().getByRole('header', { name: 'Décembre' })).toBeVisible();
    expect(within(unread!).getByText('Mardi 15')).toBeVisible();
    expect(within(unread!).getByText('Le pont ferme')).toBeVisible();
    expect(within(unread!).getByText('6 événements')).toBeVisible();
    expect(within(read!).getByText('6 événements, lue')).toBeVisible();
    expect([unread, read].map((dawn) => dawn!.props.accessibilityLabel)).toEqual([
      'Mardi 15 décembre, Le pont ferme, 6 événements',
      'Lundi 14 décembre, Hier 1, 6 événements, lue',
    ]);
    const [up, down] = top()
      .getAllByTestId('dawn-sun', { includeHiddenElements: true })
      .map((sun) => Number(styleOf(sun).bottom));
    expect(down).toBeLessThan(up!);
  });

  test('A dismissed event is not the title of its dawn', async () => {
    await showEdition(
      [anEdition(DAY), anEdition('2026-12-15', { general: stories(1), tech: stories(1, 'Outil') })],
      {
        writes: (writes) => {
          writes.networkOff = true;
        },
      },
    );
    const label = () => String(top().getByTestId('past-morning').props.accessibilityLabel);
    await press(today().getByRole('button', { name: PAST }));
    expect(label()).toBe('Mardi 15 décembre, Actualité 1, 2 événements');

    for (const [title, left] of [
      ['Actualité 1', 'Mardi 15 décembre, Outil 1, 2 événements'],
      // Without any left, the dawn only says how many there were.
      ['Outil 1', 'Mardi 15 décembre, 2 événements'],
    ] as const) {
      await press(top().getByTestId('past-morning'));
      await chooseInMenu(`${title},`, 'Pas pour moi');
      await settle();
      await goBack();
      await settle();
      expect(label()).toBe(left);
    }
  });

  test('The screen says how long the mornings are kept', async () => {
    const KEPT = 'Hippo garde les éditions des 7 derniers jours.';
    const app = await showEdition([anEdition(DAY), anEdition('2026-12-15')]);
    await press(today().getByRole('button', { name: PAST }));
    expect(top().getByText(KEPT)).toBeVisible();

    app.server.editions.kept = [anEdition(DAY)];
    await app.syncs({});

    expect(top().getByText('Aucun matin précédent.')).toBeVisible();
    expect(top().getByText(KEPT)).toBeVisible();
  });

  test('the mornings of two months are each under their own', async () => {
    await showEdition([anEdition('2026-12-02'), anEdition('2026-12-01'), anEdition('2026-11-30')], {
      now: '2026-12-02T07:00:00+01:00',
      initialUrl: '/editions',
    });

    expect(
      top()
        .getAllByRole('header')
        .map((header) => textOf(header)),
    ).toEqual(['Décembre', 'Novembre']);
    expect(top().getByText('Mardi 1er')).toBeVisible();
    expect(top().getByText('Lundi 30')).toBeVisible();
  });

  test('the tile stays in the margins at the largest text size', async () => {
    await setFontScale(3.1);
    await showEdition([anEdition(DAY), anEdition('2026-12-15')]);

    // Jest measures nothing: the text must give way, or the row is as wide as its whole text.
    const tile = today().getByRole('button', { name: PAST });
    expect(styleOf(within(tile).getByText(PAST)).flex).toBe(1);
  });

  test("Yesterday's edition shown is not a previous morning", async () => {
    await showEdition([anEdition('2026-12-15'), anEdition('2026-12-14')]);
    expect(today().getByText("L'édition d'hier")).toBeVisible();

    await press(today().getByRole('button', { name: PAST }));

    expect(
      top()
        .getAllByTestId('past-morning')
        .map((row) => row.props.accessibilityLabel),
    ).toEqual([`Lundi 14 décembre, ${titleOfDay('2026-12-14')}, 1 événement`]);
  });

  test('Without another morning there is no line', async () => {
    await showEdition({ general: [aStory('Arvenel')] });

    expect(today().queryByText(PAST)).toBeNull();
  });

  test.each([
    ['read', { read_at: READ_AT }],
    ['empty', { general: [], tech: [] }],
  ])('the line is there under an edition %s', async (_name, edition) => {
    await showEdition([anEdition(DAY, edition), anEdition('2026-12-15')]);

    expect(today().getByRole('button', { name: PAST })).toBeVisible();
  });

  test('A morning that is gone says so', async () => {
    const tenth = '2026-12-10';
    const app = await showEdition([anEdition(DAY), anEdition(tenth)]);
    await press(today().getByRole('button', { name: PAST }));
    await press(top().getByRole('button', { name: /^Jeudi 10 décembre/ }));
    expect(top().getByText(`Arvenel au matin du ${tenth}`)).toBeVisible();

    app.clock.ms = at('2026-12-17T07:00:00+01:00');
    app.server.editions.kept = [anEdition(DAY)];
    await app.syncs({});
    expect(top().getByText(GONE)).toBeVisible();
    expect(top().queryByText(/^Arvenel/)).toBeNull();

    await showEdition([anEdition(DAY)], { initialUrl: '/editions/hier' });
    expect(top().getByText(GONE)).toBeVisible();
  });

  test('a previous morning whose sources could not be read says so', async () => {
    const failed = { general: [], tech: [], sources_failed: true };
    await showEdition([anEdition('2026-12-15', failed)], { initialUrl: '/editions/2026-12-15' });

    expect(top().getByText("Les sources n'ont pas pu être lues.")).toBeVisible();
  });

  test('a previous morning made again starts folded', async () => {
    const yesterday = anEdition('2026-12-15', { general: stories(9) });
    const app = await showEdition([yesterday], { initialUrl: '/editions/2026-12-15' });
    const titles = () => top().queryAllByTestId('edition-story-title');
    await press(top().getByRole('button', { name: 'Voir les 3 autres' }));
    expect(titles()).toHaveLength(9);

    app.server.editions.kept = [{ ...yesterday, made_at: '2026-12-15T05:40:00Z' }];
    await app.syncs({});

    expect(titles()).toHaveLength(6);
  });

  test('A past edition has the new name of the section', async () => {
    await showEdition([anEdition('2026-12-14', { tech: stories(1, 'Outil') })]);
    await press(today().getByRole('button', { name: PAST }));
    await press(top().getByTestId('past-morning'));
    await settle();

    expect(top().getByRole('header', { name: 'Ta veille' })).toBeVisible();
    expect(top().queryByText(/veille tech/i)).toBeNull();
  });

  test('the mornings of the list are tall enough', async () => {
    await showEdition([anEdition('2026-12-14')], { initialUrl: '/editions' });

    const row = top().getByTestId('past-morning');
    expect(Number(styleOf(row).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
  });

  test('a morning left open goes at the midnight that ends its seven days', async () => {
    await showEdition([anEdition('2026-12-10')], {
      now: '2026-12-16T23:59:00+01:00',
      initialUrl: '/editions/2026-12-10',
    });
    expect(top().getByText('Arvenel au matin du 2026-12-10')).toBeVisible();

    await settle(60_000);

    expect(top().getByText(GONE)).toBeVisible();
  });

  test('a list whose last morning left says so', async () => {
    const app = await showEdition([anEdition(DAY), anEdition('2026-12-10')]);
    await press(today().getByRole('button', { name: PAST }));

    app.server.editions.kept = [anEdition(DAY)];
    await app.syncs({});

    expect(top().getByText('Aucun matin précédent.')).toBeVisible();
  });
});

function at(date: string): number {
  return Date.parse(date);
}
