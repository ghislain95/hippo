// Test helper: the whole app on its real routes (library design D12), its sync engine on a real
// SQLite copy (node:sqlite) and a fake server, its health check on another fake server. Imported
// by tests only.
import { act, cleanup, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { ScrollView, StyleSheet } from 'react-native';

import { createApiClient, type ApiClient } from '@/api/client';
import { lastPage } from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, syncLast, type Harness } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { createSyncEngine, type SyncEngine } from '@/features/offline/sync';

/** What the mocked modules below hand to the app. */
const mockApp: { engine: SyncEngine | null; client: ApiClient | null } = {
  engine: null,
  client: null,
};

jest.mock('@/features/offline/appEngine', () => ({ createAppEngine: () => mockApp.engine }));
jest.mock('@/api/client', () =>
  // A getter: the client changes with each test, after this module is loaded.
  Object.defineProperty(
    {
      createApiClient:
        jest.requireActual<typeof import('@/api/client')>('@/api/client').createApiClient,
    },
    'apiClient',
    { get: () => mockApp.client },
  ),
);

export { within };

type Content = Parameters<typeof lastPage>[0];

/** GET /healthz, answered by the test: a status, or never. */
export class FakeHealth {
  readonly requests: { url: string; authorization: string | null; aborted: boolean }[] = [];
  answer: number | 'never' = 200;

  readonly client = createApiClient({
    baseUrl: TEST_SERVER_URL,
    token: TEST_TOKEN,
    fetch: (input) => this.handle(input instanceof Request ? input : new Request(input)),
  });

  private handle(request: Request): Promise<Response> {
    const seen = {
      url: request.url,
      authorization: request.headers.get('Authorization'),
      aborted: false,
    };
    this.requests.push(seen);
    const { answer } = this;
    return new Promise((resolve, reject) => {
      request.signal.addEventListener('abort', () => {
        seen.aborted = true;
        reject(new Error('The request was aborted'));
      });
      if (answer !== 'never') {
        const body =
          answer === 200
            ? { status: 'ok', version: 'dev' }
            : { type: 'about:blank', title: 'Service unavailable', status: answer };
        resolve(
          new Response(JSON.stringify(body), {
            status: answer,
            headers: {
              'Content-Type': answer === 200 ? 'application/json' : 'application/problem+json',
            },
          }),
        );
      }
    });
  }
}

export type App = Harness & {
  health: FakeHealth;
  pathname: () => string;
  /** Syncs one page into the copy while the app is shown. */
  syncs: (content: Content, token?: string) => Promise<void>;
};

export type AppOptions = {
  /** What the copy holds, synced before the app starts; no copy without it. */
  content?: Content;
  /** When that sync succeeded. */
  syncedAt?: string;
  /** The time the app starts at. */
  now?: string;
  initialUrl?: string;
  /** Wraps the copy the app opens; null makes it unavailable. */
  openDb?: (db: CacheDb) => Promise<CacheDb | null>;
  /** Prepares the server's answers to the app's syncs; none is answered otherwise. */
  server?: (server: Harness['server']) => void;
};

export const NOW = '2026-12-03T10:00:00+01:00';

/**
 * Starts the app on a new copy. Without `server`, the sync at launch answers an empty page: the
 * state is up to date. `renderRouter` turns the fake timers on.
 */
export async function renderApp({
  content,
  syncedAt,
  now = NOW,
  initialUrl = '/',
  openDb = async (db) => db,
  server,
}: AppOptions = {}): Promise<App> {
  await cleanup();
  jest.useRealTimers();
  const h = await setUp();
  if (content !== undefined) {
    h.clock.ms = Date.parse(syncedAt ?? now);
    await syncLast(h, content, 'T1');
  }
  h.clock.ms = Date.parse(now);
  h.server.fallback = () => answers.page(lastPage({}, 'T2'));
  server?.(h.server);
  const engine = createSyncEngine({
    openDb: () => openDb(h.db),
    client: h.server.client,
    now: () => h.clock.ms,
  });
  const health = new FakeHealth();
  mockApp.engine = engine;
  mockApp.client = health.client;

  recordSearchCommands();
  scrollCommands();
  jest.useFakeTimers({ now: Date.parse(now) });
  const router = await renderRouter('./src/app', { initialUrl });
  await settle();
  return {
    ...h,
    engine,
    health,
    pathname: () => router.getPathname(),
    syncs: async (next, token = 'T9') => {
      h.server.answer(answers.page(lastPage(next, token)));
      await act(() => engine.sync());
      await settle();
    },
  };
}

/** Lets the reads of the copy, the answers of the server and the grouped invalidations end. */
export async function settle(ms = 400): Promise<void> {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

type Host = NonNullable<typeof screen.root>;
type Queries = ReturnType<typeof within>;
export type TabName = 'today' | 'library';

function hosts(match: (node: Host) => boolean, root: Host | null = screen.root): Host[] {
  return root?.queryAll(match) ?? [];
}

function only(found: Host[], what: string): Host {
  const [first] = found;
  if (first === undefined) {
    throw new Error(`No ${what} is rendered`);
  }
  return first;
}

const tabHosts = () => hosts((node) => node.type === 'RNSTabsScreenIOS');
const tabsHost = () =>
  only(
    hosts((node) => node.type === 'RNSTabsHostIOS'),
    'tab bar',
  );

/** The titles of the native tabs. */
export function tabTitles(): unknown[] {
  return tabHosts().map((node) => node.props.title);
}

/** The tab iOS is asked to show. */
export function shownTab(): TabName {
  return tabsHost().props.navStateRequest.selectedScreenKey === '(library)' ? 'library' : 'today';
}

/** What a tab draws, its bars included: both tabs are mounted at launch. */
export function inTab(name: TabName): Queries {
  const tab = tabHosts().find((node) => String(node.props.nativeID).includes(`(${name})`));
  return within(only(tab === undefined ? [] : [tab], `tab ${name}`));
}

/** The library's list itself. */
export function inLibraryList(): Queries {
  return within(inTab('library').getByTestId('library-list'));
}

/** The titles of the cards listed, in order. */
export function listedTitles(): string[] {
  const list = inTab('library').getByTestId('library-list');
  return hosts(
    (node) => node.props.accessibilityRole === 'button' && /, /.test(labelOf(node)),
    list,
  ).map((node) => labelOf(node).split(', ')[0] ?? '');
}

function labelOf(node: Host): string {
  return String(node.props.accessibilityLabel ?? '');
}

export async function press(element: Host): Promise<void> {
  await fireEvent.press(element);
  await settle(50);
}

/** Presses a tab of the native tab bar, as iOS tells it. */
export async function pressTab(name: TabName): Promise<void> {
  await act(async () => {
    tabsHost().props.onTabSelected({
      nativeEvent: { selectedScreenKey: `(${name})`, provenance: 1, actionOrigin: 'user' },
    });
  });
  await settle(50);
}

/** Types a text in the native search bar, as iOS tells it. */
export async function typeSearch(text: string): Promise<void> {
  const bar = only(
    hosts((node) => node.type === 'RNSSearchBar'),
    'search bar',
  );
  await act(async () => {
    bar.props.onChangeText({ nativeEvent: { text } });
  });
}

const SCREEN_HEIGHT = 800;
/** Small enough for every row of a test to stay in the window a FlatList keeps drawn. */
const ROW_HEIGHT = 20;

/** Lays the list and its drawn rows out, as iOS does: a FlatList draws no more until then. */
async function layOut(list: Host, from: number): Promise<number> {
  const layout = (y: number, height: number) => ({
    nativeEvent: { layout: { x: 0, y, width: 400, height } },
  });
  const rows = hosts((node) => typeof node.props.onLayout === 'function', list).filter(
    (node) => node !== list,
  );
  await act(async () => {
    list.props.onLayout(layout(0, SCREEN_HEIGHT));
    // The rows laid out before stay where they are.
    rows.slice(from).forEach((row, index) => {
      row.props.onLayout(layout((from + index) * ROW_HEIGHT, ROW_HEIGHT));
    });
    list.props.onContentSizeChange(400, rows.length * ROW_HEIGHT);
  });
  await settle(100);
  return rows.length * ROW_HEIGHT;
}

/** Scrolls the library down until `rows` cards are drawn, or until no more comes. */
export async function scrollDown(rows: number = Infinity): Promise<void> {
  let height = 0;
  for (let drawn = -1; drawn !== listedTitles().length && drawn < rows;) {
    drawn = listedTitles().length;
    const list = inTab('library').getByTestId('library-list');
    height = await layOut(list, height / ROW_HEIGHT);
    await fireEvent.scroll(list, {
      nativeEvent: {
        contentOffset: { x: 0, y: Math.max(height - SCREEN_HEIGHT, 0) },
        contentSize: { width: 400, height },
        layoutMeasurement: { width: 400, height: SCREEN_HEIGHT },
      },
    });
    await settle();
  }
}

/** Draws the rows already read, without telling the list that it was scrolled. */
export async function drawAll(): Promise<void> {
  let height = 0;
  for (let drawn = -1; drawn !== listedTitles().length;) {
    drawn = listedTitles().length;
    height = await layOut(inTab('library').getByTestId('library-list'), height / ROW_HEIGHT);
  }
}

/** Scrolls the library to `y`, without drawing more rows. */
export async function scrollTo(y: number): Promise<void> {
  await fireEvent.scroll(inTab('library').getByTestId('library-list'), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 400, height: 100_000 },
      layoutMeasurement: { width: 400, height: SCREEN_HEIGHT },
    },
  });
}

/** The height of the library's native header, its large title and search included, as iOS tells it. */
export async function setHeaderHeight(headerHeight: number): Promise<void> {
  const screenHosts = hosts((node) => node.type === 'RNSScreen');
  await act(async () => {
    for (const host of screenHosts) {
      host.props.onHeaderHeightChange?.({ nativeEvent: { headerHeight } });
    }
  });
  await settle(200);
}

/** The scroll commands sent since the last call: `y` by the library's list, `x` by its chips. */
export function scrollCommands(): unknown[] {
  // React Native's jest setup replaces ScrollView by a class whose scrollTo is one jest function.
  const { scrollTo: command } = (
    ScrollView as unknown as { prototype: { scrollTo: jest.Mock<void, [unknown]> } }
  ).prototype;
  const sent = command.mock.calls.map(([args]) => args);
  command.mockClear();
  return sent;
}

/** Pulls the library's list down, as iOS tells it. */
export async function pullLibrary(): Promise<void> {
  await fireEvent(inTab('library').getByTestId('library-list'), 'refresh');
}

const searchBarCommands: string[] = [];

/** The commands sent to the native search bar since the app started: jest does not draw its text. */
export function searchCommands(): string[] {
  return [...searchBarCommands];
}

function recordSearchCommands(): void {
  searchBarCommands.length = 0;
  const { Commands } = jest.requireActual<{ Commands: Record<string, () => void> }>(
    'react-native-screens/lib/commonjs/fabric/SearchBarNativeComponent',
  );
  jest.spyOn(Commands, 'cancelSearch').mockImplementation(() => {
    searchBarCommands.push('cancelSearch');
  });
}

/** The flat style of an element. */
export function styleOf(element: Host): Record<string, unknown> {
  return { ...StyleSheet.flatten(element.props.style) };
}

/** Every text drawn by the app. */
export function allTexts(): Host[] {
  return hosts((node) => node.type === 'Text');
}

/** The tint of the native tab bar. */
export function tabBarTint(): unknown {
  return tabsHost().props.tabBarTintColor;
}
