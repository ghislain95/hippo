// The launch screen and what lets it leave (app-shell; capture-and-states design D1), on the app's
// real routes and a real copy; iOS's own part is `testing/fakeLaunchScreen`.
import { screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { heldCopy } from '@/features/library/__fixtures__/heldCopy';
import { anEdition, anItem } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import type { FakeLaunchScreen } from '@/testing/fakeLaunchScreen';
import { statsAnswers } from '@/testing/fakeStats';
import {
  inTab,
  inTop,
  pressTab,
  renderApp,
  screenText,
  settle,
  statusBar,
  type AppOptions,
} from '@/testing/renderApp';

/** The time `renderApp` lets pass once the app is started. */
const STARTED_MS = 400;
const FADE = { fade: true, duration: 200 };
const TARTE = { items: [anItem({ title: 'Tarte' })] };
const silent: AppOptions['server'] = (server) => {
  server.fallback = () => answers.never();
};
/** A copy that never opens. */
const neverOpens = () => new Promise<never>(() => undefined);

/** This copy, which waits before each of its answers. */
async function afterWaiting(db: CacheDb, wait: (sql: string) => Promise<unknown>) {
  const waiting: CacheDb = {
    ...db,
    all: async <T,>(sql: string, params?: Parameters<CacheDb['all']>[1]) => {
      await wait(sql);
      return db.all<T>(sql, params);
    },
    first: async <T,>(sql: string, params?: Parameters<CacheDb['first']>[1]) => {
      await wait(sql);
      return db.first<T>(sql, params);
    },
  };
  return waiting;
}

/** A copy whose reads that name `table` wait for `release`. */
function slowTable(table: string) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  return {
    release,
    openDb: (db: CacheDb) =>
      afterWaiting(db, async (sql) => (sql.includes(table) ? released : undefined)),
  };
}

/** What `read` says at the moment the launch screen leaves. */
function atExit<T>(launch: FakeLaunchScreen, read: () => T): { value?: T } {
  const seen: { value?: T } = {};
  launch.onExit = () => {
    seen.value = read();
  };
  return seen;
}

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The launch screen shows the mascot until the first screen can be read', () => {
  test('The launch screen leaves with the first screen readable', async () => {
    const copy = heldCopy();
    copy.hold();
    const { launch } = await renderApp({ content: TARTE, openDb: copy.openDb });
    const item = atExit(launch, () => inTab('today').queryByText('Tarte') !== null);
    await settle(1_000);
    expect(launch.shown).toBe(true);

    copy.release();
    await settle(50);

    expect(launch.exits).toEqual([FADE]);
    expect(item.value).toBe(true);
    await settle(10_000);
    expect(launch.exits).toHaveLength(1);
  });

  test('the first screen is whole when the launch screen leaves: each block has read the copy', async () => {
    // Every reading takes a while, so that a block that reads once the first has answered is seen.
    const slow = (db: CacheDb) =>
      afterWaiting(db, () => new Promise((resolve) => setTimeout(resolve, 20)));
    const today = () => screenText(screen.getByTestId('today-screen'));
    const seen: { value?: string } = {};
    const app = await renderApp({
      content: TARTE,
      editions: [anEdition('2026-12-03'), anEdition('2026-12-02')],
      // Each read by a block that an answer of the copy brings: the edition, then « À lire ».
      lessProposals: [{ topic_id: 7, name: 'Java et JVM', dismissed: 3 }],
      itemGestures: { right: 'none', left: 'correct' },
      openDb: slow,
      server: silent,
      launch: (launch) => {
        launch.onExit = () => {
          seen.value = today();
        };
      },
    });
    await settle(1_000);

    expect(app.launch.exits).toHaveLength(1);
    expect(today()).toContain('Tarte');
    expect(today()).toContain('Java et JVM');
    expect(today()).toContain('Corriger');
    expect(seen.value).toBe(today());
  });

  test('The launch screen does not wait for the server', async () => {
    const { launch, stats } = await renderApp({
      content: TARTE,
      server: silent,
      stats: statsAnswers.never(),
    });
    // Aujourd'hui asks it for the statistics at once.
    expect(stats.requests).toHaveLength(1);

    expect(launch.exits).toEqual([FADE]);
    expect(inTab('today').getByText('Tarte')).toBeVisible();
  });

  test('The first sync is not hidden by the launch screen', async () => {
    const { launch, engine } = await renderApp({ server: silent });

    expect(engine.getState().kind).toBe('syncing');
    expect(launch.exits).toEqual([FADE]);
    expect(inTab('today').getByText('Première synchronisation')).toBeVisible();
  });

  test('A copy that cannot be opened is said at once', async () => {
    const { launch } = await renderApp({ openDb: async () => null });

    expect(launch.exits).toEqual([FADE]);
    expect(inTab('today').getByRole('header', { name: 'Copie locale indisponible' })).toBeVisible();
  });

  test('a copy read again does not keep it: what the screen shows is already true', async () => {
    const slow = slowTable('gesture_settings');
    // The item being read, which Aujourd'hui alone asks for, is answered once only.
    let again = false;
    const openDb = async (db: CacheDb) =>
      afterWaiting(await slow.openDb(db), async (sql) =>
        again && sql.includes('AS read_at') ? new Promise(() => undefined) : undefined,
      );
    const app = await renderApp({ content: TARTE, openDb });
    again = true;
    await app.syncs({ items: [anItem({ title: 'Gratin' })] });
    expect(app.launch.shown).toBe(true);

    slow.release();
    await settle(50);

    expect(app.launch.exits).toEqual([FADE]);
    expect(inTab('today').getByText('Tarte')).toBeVisible();
  });

  test.each<[string, AppOptions]>([
    ['the copy has answered', {}],
    ['the limit is reached', { openDb: neverOpens }],
  ])('the status bar is the one of the launch, then of the night sky once %s', async (_, given) => {
    const copy = heldCopy();
    copy.hold();
    const { launch } = await renderApp({
      content: TARTE,
      now: '2026-12-03T22:30:00+01:00',
      openDb: copy.openDb,
      ...given,
    });
    expect([launch.shown, statusBar()]).toEqual([true, 'dark']);

    if (given.openDb === undefined) {
      copy.release();
    }
    // React Native tells iOS just after.
    await settle(4_000 - STARTED_MS + 20);

    expect([launch.shown, statusBar()]).toEqual([false, 'light']);
  });

  test('The launch screen has a limit', async () => {
    const { launch } = await renderApp({ openDb: neverOpens });
    await settle(3_999 - STARTED_MS);
    expect(launch.shown).toBe(true);

    await settle(1);

    expect(launch.exits).toEqual([FADE]);
    expect(inTab('today').getByText('Jeudi 3 décembre')).toBeVisible();
    for (const name of ['Capturer', 'Réglages']) {
      expect(inTab('today').getByRole('button', { name })).toBeVisible();
    }
  });

  test.each<[string, AppOptions]>([
    ['the chosen theme is never read, so that nothing is drawn', { holdThemeChoice: true }],
    ['the copy is open but never answers', {}],
  ])('the limit holds when %s', async (what, options) => {
    const copy = heldCopy();
    copy.hold();
    const { launch } = await renderApp({ content: TARTE, openDb: copy.openDb, ...options });
    await settle(3_999 - STARTED_MS);
    expect([what, launch.shown]).toEqual([what, true]);

    await settle(1);

    expect([what, launch.shown]).toEqual([what, false]);
    copy.release();
  });

  test('Opened on an event, the app waits for that event', async () => {
    const copy = slowTable('editions');
    const edition = anEdition('2026-12-03');
    const [event] = edition.general;
    const { launch } = await renderApp({
      content: {},
      editions: [edition],
      openDb: copy.openDb,
      initialUrl: `/editions/2026-12-03/${event!.id}`,
    });
    const title = () => inTop('today').queryAllByText(event!.title).length > 0;
    const shown = atExit(launch, title);
    await settle(600);
    expect(launch.shown).toBe(true);
    expect(title()).toBe(false);

    copy.release();
    await settle(100);

    expect(launch.exits).toHaveLength(1);
    expect(shown.value).toBe(true);
  });

  test('The launch screen fades with reduced motion too', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const { launch } = await renderApp({ content: TARTE });

    expect(launch.exits).toEqual([FADE]);
  });

  test('it does not come back while the app runs', async () => {
    const app = await renderApp({ content: TARTE });
    await app.syncs({ items: [anItem({ title: 'Gratin' })] });
    await pressTab('library');
    await settle(5_000);

    expect(app.launch.shown).toBe(false);
    expect(app.launch.exits).toHaveLength(1);
  });
});
