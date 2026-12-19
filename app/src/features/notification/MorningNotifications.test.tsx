// The morning notification of the running app (morning-notification): planned from the copy and
// the choice, the permission at the first launch, the background task, the touch. On the app's real
// routes, a real copy and a fake server; iOS notifications and tasks are fakes (design D12).
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AppState, type AppStateStatus } from 'react-native';

import { aStory, stories } from '@/features/edition/__fixtures__/edition';
import { anEdition, anItem, middlePage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import {
  inTab,
  press,
  pressTab,
  renderApp,
  settle,
  shownTab,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

import { rawOf } from './choice';
import { replanMornings } from './replan';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const DAY = '2026-12-19';
const ITEM = '01JB8Z6Q4M1X2Y3Z4A00000042';
const AWAITED = { title: "L'édition du matin", body: 'Ouvre Hippo pour la recevoir.' };
const minutes = (count: number) => `${count}${NO_BREAK_SPACE}min`;

/** The local hour and minute of each planned notification, as « 7:00 ». */
const hoursOf = (app: App) =>
  app.notifications.planned().map(({ at }) => {
    const date = new Date(at);
    return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  });

const daysOf = (app: App) =>
  app.notifications.planned().map(({ id }) => id.slice('morning-'.length));
const todayOf = (app: App) => app.notifications.held.get(`morning-${DAY}`);

/** The app at `time` (« 06:00 », « 06:59:30 ») on 19 December, its planning ended. */
async function launch(time: string, options: AppOptions = {}): Promise<App> {
  const seconds = time.length === 5 ? `${time}:00` : time;
  const app = await renderApp({ now: `${DAY}T${seconds}+01:00`, content: {}, ...options });
  await planned();
  return app;
}

/** Lets the plannings under way end. */
async function planned(): Promise<void> {
  await settle();
  await act(() => replanMornings());
  await settle();
}

/** The app comes back to the foreground: the listeners of AppState are spied before the launch. */
function spyAppState(): (state: AppStateStatus) => Promise<void> {
  const listeners: ((state: AppStateStatus) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener as (state: AppStateStatus) => void);
    return { remove: () => undefined };
  });
  return async (state) => {
    await act(async () => listeners.forEach((listener) => listener(state)));
    await planned();
  };
}

async function openSettings(): Promise<void> {
  await press(inTab('today').getByRole('button', { name: 'Réglages' }));
  await settle(100);
}

describe('Each planning replaces the previous one', () => {
  test('A second planning leaves only its own notifications', async () => {
    const app = await launch('21:00');
    expect(hoursOf(app)).toEqual(Array(6).fill('7:00'));

    app.morningStore.value = rawOf({ on: true, minutes: 8 * 60 });
    await planned();

    expect(hoursOf(app)).toEqual(Array(6).fill('8:00'));
  });

  test('A notification iOS refuses does not stop the others', async () => {
    const app = await launch('21:00');
    app.notifications.refused.add('morning-2026-12-22');

    app.morningStore.value = rawOf({ on: true, minutes: 8 * 60 });
    await planned();

    expect(hoursOf(app)).toEqual(['8:00', '8:00', '8:00', '8:00', '8:00']);
    expect(daysOf(app)).not.toContain('2026-12-22');
  });

  test('A morning less than a minute ahead is not planned', async () => {
    const app = await launch('06:59:30');

    expect(daysOf(app)[0]).toBe('2026-12-20');
  });

  test('Two plannings at once end with the latest choice', async () => {
    const app = await launch('21:00');

    app.morningStore.value = rawOf({ on: true, minutes: 7 * 60 });
    const first = replanMornings();
    app.morningStore.value = rawOf({ on: true, minutes: 9 * 60 });
    const second = replanMornings();
    await act(() => Promise.all([first, second]).then(() => undefined));
    await settle();

    expect(hoursOf(app)).toEqual(Array(6).fill('9:00'));
  });
});

describe('The notification tells what the copy holds', () => {
  test("Finishing before the hour drops today's notification", async () => {
    const app = await launch('07:40', {
      morningChoice: rawOf({ on: true, minutes: 8 * 60 }),
      editions: [anEdition(DAY, { general: stories(3), reading_minutes: 2 })],
    });
    expect(todayOf(app)?.body).toBe(`3 événements · ${minutes(2)}`);

    await press(inTab('today').getByRole('button', { name: "J'ai terminé" }));
    await planned();

    expect(todayOf(app)).toBeUndefined();
    expect(daysOf(app)).toEqual(['20', '21', '22', '23', '24', '25'].map((d) => `2026-12-${d}`));
  });

  test("An edition that arrives updates today's notification", async () => {
    const app = await launch('06:20');
    expect(todayOf(app)).toMatchObject(AWAITED);

    app.server.editions.kept = [anEdition(DAY, { general: stories(4), reading_minutes: 2 })];
    await app.syncs({});
    await act(() => app.engine.idle());
    await planned();

    expect(todayOf(app)).toMatchObject({
      title: 'Ton édition est prête',
      body: `4 événements · ${minutes(2)}`,
    });
  });
});

describe('Nothing is planned when the notification is off or refused', () => {
  test('Turning the notification off removes them all', async () => {
    const app = await launch('21:00');
    expect(app.notifications.planned()).toHaveLength(6);

    await openSettings();
    await act(async () => {
      fireEvent(screen.getByTestId('morning-switch'), 'valueChange', false);
    });
    await planned();

    expect(app.notifications.planned()).toEqual([]);
  });

  test('A permission refused in iOS plans nothing', async () => {
    const moveTo = spyAppState();
    const app = await launch('21:00');
    expect(app.notifications.planned()).toHaveLength(6);

    app.notifications.permission = 'denied';
    await moveTo('background');
    await moveTo('active');

    expect(app.notifications.planned()).toEqual([]);
  });
});

describe('The permission is asked at the first launch', () => {
  test('The first launch asks', async () => {
    const app = await launch('06:00', { permission: 'undetermined' });

    expect(app.notifications.questions).toEqual([
      { ios: { allowAlert: true, allowSound: true, allowBadge: false } },
    ]);
    expect(app.notifications.planned()).toHaveLength(7);
  });

  test('An app started in the background asks at its first opening', async () => {
    jest.replaceProperty(AppState, 'currentState', 'background');
    const moveTo = spyAppState();
    const app = await launch('05:00', { permission: 'undetermined' });
    expect(app.notifications.questions).toEqual([]);

    jest.replaceProperty(AppState, 'currentState', 'active');
    await moveTo('active');

    expect(app.notifications.questions).toHaveLength(1);
    expect(app.notifications.planned()).toHaveLength(7);
  });

  test('A later launch does not ask', async () => {
    const app = await launch('06:00', { permission: 'denied' });

    expect(app.notifications.questions).toEqual([]);
    expect(app.notifications.planned()).toEqual([]);
  });

  test('a provisional permission plans the notifications', async () => {
    const app = await launch('06:00', { permission: 'provisional' });

    expect(app.notifications.planned()).toHaveLength(7);
  });
});

describe('The choice belongs to the iPhone', () => {
  test('Without a kept choice the notification is on at 7:00', async () => {
    const app = await launch('06:00');

    expect(hoursOf(app)).toEqual(Array(7).fill('7:00'));
  });

  test('A kept choice survives a new copy', async () => {
    const app = await launch('21:00', { morningChoice: rawOf({ on: true, minutes: 8 * 60 + 30 }) });
    expect(hoursOf(app)).toEqual(Array(6).fill('8:30'));

    // The server no longer knows the copy's token: the copy is erased and filled again.
    app.server.answer(answers.expired());
    await app.syncs({});
    await act(() => app.engine.idle());
    await planned();

    expect(app.server.requests.some(({ syncToken }) => syncToken === null)).toBe(true);
    expect(hoursOf(app)).toEqual(Array(6).fill('8:30'));
  });

  test.each([
    ['not JSON', '{on'],
    ['an hour not offered', rawOf({ on: true, minutes: 7 * 60 + 15 })],
  ])('a choice %s counts as on at 7:00', async (_, kept) => {
    const app = await launch('21:00', { morningChoice: kept });

    expect(hoursOf(app)).toEqual(Array(6).fill('7:00'));
  });

  test('A file that cannot be read keeps what was planned', async () => {
    const app = await launch('21:00', { morningChoice: rawOf({ on: true, minutes: 8 * 60 }) });
    expect(hoursOf(app)).toEqual(Array(6).fill('8:00'));

    app.morningStore.readError = new Error('disk I/O error');
    await planned();

    expect(hoursOf(app)).toEqual(Array(6).fill('8:00'));
  });

  test('a choice kept off plans nothing', async () => {
    const app = await launch('21:00', { morningChoice: rawOf({ on: false, minutes: 7 * 60 }) });

    expect(app.notifications.planned()).toEqual([]);
    expect(app.tasks.registered.size).toBe(0);
  });
});

describe('A background task looks for the edition', () => {
  test('The background task brings the numbers', async () => {
    const moveTo = spyAppState();
    const app = await launch('05:50');
    await moveTo('inactive');
    await moveTo('background');
    expect(todayOf(app)).toMatchObject(AWAITED);
    expect([...app.tasks.registered.values()]).toEqual([{ minimumInterval: 30 }]);

    app.server.editions.kept = [anEdition(DAY, { general: stories(6), reading_minutes: 4 })];
    let results: unknown[] = [];
    await act(async () => {
      results = await app.tasks.runAll();
    });
    await settle();

    expect(results).toEqual([1]);
    expect(await app.engine.shownEdition(DAY)).not.toBeNull();
    expect(todayOf(app)).toMatchObject({ body: `6 événements · ${minutes(4)}` });
  });

  test('A background task without network keeps the notification', async () => {
    const app = await launch('05:50');
    app.server.fallback = () => answers.noAnswer();
    app.server.editions.answer('list', answers.noAnswer());

    let results: unknown[] = [];
    await act(async () => {
      results = await app.tasks.runAll();
    });
    await settle();

    expect(results).toEqual([1]);
    expect(todayOf(app)).toMatchObject(AWAITED);
  });

  test('The end of the background task cancels its sync', async () => {
    const app = await launch('05:50');
    // Its sync applies a first page, then waits for the next one.
    app.server.answer(
      answers.page(middlePage({ items: [anItem({ id: ITEM })] }, 'C1')),
      answers.never(),
    );

    let ran: Promise<unknown[]> = Promise.resolve([]);
    await act(async () => {
      ran = app.tasks.runAll();
    });
    await act(() => app.server.receivedRequests(3));
    await act(async () => app.tasks.expire());
    let results: unknown[] = [];
    await act(async () => {
      results = await ran;
    });

    expect(app.server.requests.at(-1)?.aborted).toBe(true);
    expect(results).toEqual([1]);
    // What the sync applied before it was cancelled stays in the copy.
    expect(await app.db.first('SELECT id FROM items WHERE id = ?', [ITEM])).toEqual({ id: ITEM });
  });

  test('iOS refusing the task never stops the notifications', async () => {
    const app = await launch('21:00');
    app.tasks.registered.clear();
    app.tasks.refusal = new Error('BackgroundTasksNotConfigured');

    app.morningStore.value = rawOf({ on: true, minutes: 8 * 60 });
    await planned();

    expect(hoursOf(app)).toEqual(Array(6).fill('8:00'));
    expect(app.tasks.registered.size).toBe(0);
  });

  test('background tasks unavailable on the iPhone ask nothing of iOS', async () => {
    const app = await launch('21:00');
    app.tasks.registered.clear();
    app.tasks.restricted = true;
    await planned();

    expect(app.notifications.planned()).toHaveLength(6);
    expect(app.tasks.registered.size).toBe(0);
  });

  test('Turning the notification off withdraws the task', async () => {
    const app = await launch('21:00');
    expect(app.tasks.registered.size).toBe(1);

    await openSettings();
    await act(async () => {
      fireEvent(screen.getByTestId('morning-switch'), 'valueChange', false);
    });
    await planned();

    expect(app.tasks.registered.size).toBe(0);
  });

  test('a task asked is not asked again at each planning', async () => {
    const app = await launch('21:00');
    await planned();
    await planned();

    expect(app.tasks.registrations).toBe(1);
  });
});

describe("Touching the notification opens Aujourd'hui", () => {
  test("A touch from the Bibliothèque opens Aujourd'hui", async () => {
    const app = await launch('07:00');
    await pressTab('library');
    expect(shownTab()).toBe('library');

    await act(async () => app.notifications.touch());
    await settle();

    expect(shownTab()).toBe('today');
  });

  test("A touch while Réglages is open shows Aujourd'hui", async () => {
    const app = await launch('07:00');
    await openSettings();
    expect(screen.getByTestId('settings-screen')).toBeTruthy();

    await act(async () => app.notifications.touch());
    await settle();

    expect(screen.queryByTestId('settings-screen')).toBeNull();
    expect(shownTab()).toBe('today');
  });

  test('a notification is shown while the app is open', async () => {
    const app = await launch('07:00');

    expect(app.notifications.handled).toBe(true);
  });
});

describe('The notification shows no title of the edition', () => {
  test('no planned notification holds a title of the held edition', async () => {
    const app = await launch('06:00', {
      editions: [anEdition(DAY, { general: [aStory('Un titre bien reconnaissable')] })],
    });

    expect(JSON.stringify(app.notifications.planned())).not.toContain('reconnaissable');
  });
});
