// Test helper: the whole app on its real routes (library design D12), its sync engine on a real
// SQLite copy (node:sqlite) and a fake server, its health check, its statistics, its choices of the
// watch and its writes on four other fake servers behind one client (explore design D15, settings
// design D3). The native boundaries of Réglages are fakes too: the theme choice's store, the
// appearance, the file system and its download, the share sheet (settings design D2, D6). Imported
// by tests only.
import { router, type Href } from 'expo-router';
import {
  act,
  cleanup,
  fireEvent,
  getMockContext,
  renderRouter,
  screen,
  within,
} from 'expo-router/testing-library';
import type { ReactElement } from 'react';
import {
  ActionSheetIOS,
  Alert,
  Appearance,
  DeviceEventEmitter,
  Dimensions,
  ScrollView,
  Share,
  StyleSheet,
  type AlertButton,
  type ShareContent,
} from 'react-native';

import { createApiClient, type ApiClient } from '@/api/client';
// The entry of the app defines the background task of the morning notification (index.ts): the
// routes do not, so every app of a test has it defined, as the app has.
import '@/features/notification/morningTask';
import type { components } from '@/api/schema.gen';
import { holdLaunchScreen } from '@/features/launch/launchScreen';
import {
  lastPage,
  type Edition,
  type Follow,
  type ShoppingLine,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import {
  imageOptions,
  setUp,
  syncLast,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import type { OpenLibrary } from '@/features/library/openLibrary';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { createSyncEngine, type SyncEngine } from '@/features/offline/sync';

import { answerUploadsWith, resetFileSystem, type FakeExport } from './fakeFileSystem';
import { resetImagePicker, type FakeImagePicker } from './fakeImagePicker';
import { FakeItemGestures } from './fakeItemGestures';
import { resetLaunchScreen, type FakeLaunchScreen } from './fakeLaunchScreen';
import {
  resetNotifications,
  type FakeBackgroundTasks,
  type FakeNotifications,
  type FakePermission,
} from './fakeNotifications';
import {
  currentMorningChoice,
  resetMorningChoice,
  type MemoryMorningChoiceStore,
} from './morningChoiceMemory';
import { FakeNews } from './fakeNews';
import { FakeStats, type StatsAnswer } from './fakeStats';
import { FakeWrites } from './fakeWrites';
import { resetZoom } from './fakeZoom';
import type { NativeHeaderItem, NativeMenuLine } from './nativeHeader';
import { requestSignal } from './requestSignal';
import {
  resetThemeChoice,
  themeChoiceMemory,
  type MemoryThemeChoiceStore,
} from './themeChoiceMemory';

/** A text, a URL without any text (as some apps copy a link), or a clipboard that cannot be read. */
export type ClipboardContent = string | { url: string } | Error;

/** What the mocked modules below hand to the app. */
const mockApp: {
  engine: SyncEngine | null;
  client: ApiClient | null;
  /** The props of each child the context menu was given, in order of drawing. */
  menuChildren: Record<string, unknown>[];
  /**
   * The titles of the actions of each context menu drawn, by the `testID` and the accessibility
   * label of its child, with what each action does and what is written above them.
   */
  menuTitles: {
    testID: unknown;
    label: unknown;
    titles: string[];
    heading: string | undefined;
    actions: { title: string; disabled?: boolean; onPress: () => void }[];
  }[];
  /** What the clipboard gives: its text, empty without any; an error when it cannot be read. */
  clipboard: ClipboardContent;
  /** How many times its content was read: iOS may ask the user at each. */
  clipboardReads: number;
  /** The app's own way to a list, as the screens drawn were given it. */
  openLibrary: OpenLibrary | null;
} = {
  engine: null,
  client: null,
  menuChildren: [],
  menuTitles: [],
  clipboard: '',
  clipboardReads: 0,
  openLibrary: null,
};

jest.mock('@/features/offline/appEngine', () => ({
  createAppEngine: () => mockApp.engine,
  appEngine: () => mockApp.engine,
}));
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
// The real function, kept for `openList`: a test of a list does not go through the shelves.
jest.mock('@/features/library/openLibrary', () => {
  const actual = jest.requireActual<typeof import('@/features/library/openLibrary')>(
    '@/features/library/openLibrary',
  );
  return {
    ...actual,
    useOpenLibrary: () => {
      const openLibrary = actual.useOpenLibrary();
      mockApp.openLibrary = openLibrary;
      return openLibrary;
    },
  };
});
// The native context menu renders nothing in jest, its row included (explore design, Context): the
// row alone is drawn, and its gestures are reached through its accessibility actions. The props of
// the row are kept: the menu's link needs them in a given form (`menuChildStyles`). A row without
// `role` fails here: on iOS the link would give it its own, and VoiceOver would say « lien ». A row that
// `opens` a screen is drawn with the link that opens it (`fakeZoom`).
jest.mock('@/ui/ContextMenu', () => {
  const { createElement: h } = jest.requireActual<typeof import('react')>('react');
  const { GrowingLink } = jest.requireActual<typeof import('./fakeZoom')>('./fakeZoom');
  return {
    ContextMenu: ({
      actions = [],
      title,
      opens,
      children,
    }: {
      actions?: { title: string; disabled?: boolean; onPress: () => void }[];
      title?: string;
      opens?: import('@/ui/zoom').Opening;
      children: ReactElement<Record<string, unknown>>;
    }) => {
      if (children.props.role === undefined) {
        throw new Error('The row of a context menu needs `role`: its link passes `role="link"`');
      }
      mockApp.menuChildren.push(children.props);
      mockApp.menuTitles.push({
        testID: children.props.testID,
        label: children.props.accessibilityLabel,
        titles: actions.map((action) => action.title),
        heading: title,
        actions,
      });
      return opens === undefined ? children : h(GrowingLink, { ...opens, children });
    },
  };
});
// The native zoom of a link draws nothing in jest either (review-deck design D6): see `fakeZoom`.
jest.mock('@/ui/ZoomLink', () => ({
  ZoomLink: jest.requireActual<typeof import('./fakeZoom')>('./fakeZoom').GrowingLink,
}));
jest.mock('@/ui/ZoomTarget', () => ({
  ZoomTarget: jest.requireActual<typeof import('./fakeZoom')>('./fakeZoom').ZoomTarget,
}));
// The build's configuration, as the fake servers know it (`TEST_SERVER_URL`, `TEST_TOKEN`):
// written out, the factory runs before the fixtures' module can be read.
jest.mock('@/config', () => ({
  readConfig: () => ({
    apiUrl: 'http://hippo.test',
    apiToken: 'test-token-0123456789abcdef012345',
  }),
}));
// The caches folder and the native download of the export, in memory (settings design D6).
jest.mock(
  'expo-file-system',
  () =>
    jest.requireActual<typeof import('./fakeFileSystem')>('./fakeFileSystem').fakeFileSystemModule,
);
// The iOS photo picker (app-capture design D7).
jest.mock(
  'expo-image-picker',
  () =>
    jest.requireActual<typeof import('./fakeImagePicker')>('./fakeImagePicker')
      .fakeImagePickerModule,
);
// The system clipboard is a native boundary, like Alert (item-fiche design D17).
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(() => Promise.resolve(true)),
  // What the clipboard holds is told without reading it; its content is read by the two others.
  hasStringAsync: async () => mockApp.clipboard !== '' && !mockClipboardUrl(),
  hasUrlAsync: async () => mockClipboardUrl() !== null,
  // iOS answers an empty text when the user refuses the paste, as for an empty clipboard.
  getStringAsync: async () => {
    mockApp.clipboardReads += 1;
    if (mockApp.clipboard instanceof Error) {
      throw mockApp.clipboard;
    }
    return typeof mockApp.clipboard === 'string' ? mockApp.clipboard : '';
  },
  getUrlAsync: async () => {
    mockApp.clipboardReads += 1;
    return mockClipboardUrl();
  },
}));
const mockClipboardUrl = () =>
  typeof mockApp.clipboard === 'object' && 'url' in mockApp.clipboard
    ? mockApp.clipboard.url
    : null;
// Keeping the screen awake is a native boundary too (fiche-templates design D5, D9).
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));
// Jest draws no native header item (testing.md, « Barres natives »): the fiche's pin button and
// « ⋯ » menu become plain buttons, each with its title, subtitle and state.
jest.mock('@/features/fiche/FicheMenu', () => {
  const { createElement: h } = jest.requireActual<typeof import('react')>('react');
  const { Pressable, View } = jest.requireActual<typeof import('react-native')>('react-native');
  // Its texts follow the text size, as iOS draws those of the bar.
  const { ThemedText } = jest.requireActual<typeof import('@/ui/ThemedText')>('@/ui/ThemedText');
  return {
    FicheMenu: ({ pin, actions }: import('@/features/fiche/FicheMenu').FicheMenuProps) =>
      h(
        View,
        null,
        h(Pressable, {
          testID: 'fiche-pin-button',
          accessibilityRole: 'button',
          accessibilityLabel: pin.title,
          onPress: pin.onPress,
        }),
        h(
          View,
          { testID: 'fiche-menu' },
          ...actions.map((action) =>
            h(
              Pressable,
              {
                key: action.key,
                // The icon iOS draws beside its title.
                testID: `symbol:${action.icon}`,
                accessibilityRole: 'button',
                accessibilityLabel: action.title,
                accessibilityState: { disabled: action.disabled },
                disabled: action.disabled,
                onPress: action.onPress,
              },
              h(ThemedText, null, action.title),
              action.subtitle === null ? null : h(ThemedText, { size: 'caption' }, action.subtitle),
            ),
          ),
        ),
      ),
  };
});

export { within };
export { closesInto, grownScreens } from './fakeZoom';

type Content = Parameters<typeof lastPage>[0];

/** GET /healthz, answered by the test: a status, or never. */
export class FakeHealth {
  readonly requests: { url: string; authorization: string | null; aborted: boolean }[] = [];
  answer: number | 'never' = 200;

  handle(request: Request): Promise<Response> {
    const seen = {
      url: request.url,
      authorization: request.headers.get('Authorization'),
      aborted: false,
    };
    this.requests.push(seen);
    const { answer } = this;
    return new Promise((resolve, reject) => {
      requestSignal(request).addEventListener('abort', () => {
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
  /** GET /api/stats, apart from the writes. */
  stats: FakeStats;
  /** /api/news, which holds the topics and sources of the watch. */
  news: FakeNews;
  /** /api/item-gestures for the app's own client: Réglages changing the setting of « À lire ». */
  itemGestures: FakeItemGestures;
  /** The native download of GET /api/export, and the caches folder it writes in. */
  export: FakeExport;
  /** The iOS photo picker: cancelled, until the test says what the user chooses. */
  picker: FakeImagePicker;
  /** The theme choice's store, in memory. */
  themeStore: MemoryThemeChoiceStore;
  /** iOS's notifications of the app, its permission and the touches (morning-notification). */
  notifications: FakeNotifications;
  /** The background tasks asked of iOS, which a test runs as iOS would. */
  tasks: FakeBackgroundTasks;
  /** The morning notification's choice kept on the phone. */
  morningStore: MemoryMorningChoiceStore;
  /** The launch screen iOS keeps over the app until it is told to let it be seen. */
  launch: FakeLaunchScreen;
  /** The writes, management and item ones, and the captures: every other `/api/…` but the sync. */
  writes: FakeWrites;
  pathname: () => string;
  /**
   * Syncs one page into the copy while the app is shown. The page carries the server's review
   * date: the one given, else the last one given (the content's at first).
   */
  syncs: (content: Content, token?: string) => Promise<void>;
};

export type AppOptions = {
  /** What the copy holds, synced before the app starts; no copy without it. */
  content?: Content;
  /**
   * The server's morning editions: the copy holds them with `content`, else the sync at launch
   * brings them. The test changes them later by `app.server.editions.kept`.
   */
  editions?: Edition[];
  /** The server's shopping list, held as the editions are; a server without it answers `404`. */
  shopping?: ShoppingLine[];
  /**
   * The server's followed events, held as the editions are; a server without them answers `404`.
   * The same array is listed later: a test changes it in place.
   */
  follows?: Follow[];
  /** The server's swipe setting, held as the editions are; without it, `404` and the defaults. */
  gestures?: components['schemas']['EditionGestures'];
  /** The proposals of less room the list of the editions answers, held as the editions are. */
  lessProposals?: components['schemas']['LessProposal'][];
  /**
   * The server's swipe setting of « À lire »: the sync reads it, and `app.itemGestures` starts from
   * it; without it, the sync is answered `404`, and the copy keeps the defaults.
   */
  itemGestures?: components['schemas']['ItemGestures'];
  /** Prepares the answers to Réglages changing the setting of « À lire », before the app starts. */
  itemGestureServer?: (fake: FakeItemGestures) => void;
  /** When that sync succeeded. */
  syncedAt?: string;
  /** The time the app starts at. */
  now?: string;
  initialUrl?: string;
  /** Wraps the copy the app opens; null makes it unavailable. */
  openDb?: (db: CacheDb) => Promise<CacheDb | null>;
  /** Wraps the queue the app opens, to make its writes fail. */
  openQueue?: (db: CacheDb) => Promise<CacheDb | null>;
  /** Prepares the launch screen, to see what is shown when it leaves. */
  launch?: (launch: FakeLaunchScreen) => void;
  /** Prepares the server's answers to the app's syncs; none is answered otherwise. */
  server?: (server: Harness['server']) => void;
  /** Prepares the answers to the app's other `/api/…` requests, before it starts. */
  writes?: (writes: FakeWrites) => void;
  /** Prepares the topics and sources of the watch, before the app starts. */
  news?: (news: FakeNews) => void;
  /** The answer to every statistics request, until the test changes `app.stats.answer`. */
  stats?: StatsAnswer;
  /** The raw theme choice stored before the app starts; an error makes it unreadable. */
  themeChoice?: string | Error;
  /** A relaunch: the theme choice's store of the previous `renderApp` is kept. */
  keepThemeChoice?: boolean;
  /** Holds the read of the theme choice at launch until `app.themeStore.release()`. */
  holdThemeChoice?: boolean;
  /** Files in the caches folder at launch, by their path under it (`export/old.zip`). */
  cacheFiles?: string[];
  /** What iOS allows Hippo's notifications at launch; granted by default. */
  permission?: FakePermission;
  /** The raw morning notification choice kept before the app starts; an error: unreadable. */
  morningChoice?: string | Error;
  /**
   * The app opened again on the same phone as this previous `renderApp`, which it ends, whatever it
   * was doing: its copy, its queue and its files are kept. The servers and the picker are new.
   */
  relaunch?: App;
};

export const NOW = '2026-12-03T10:00:00+01:00';

const ROUTES = './src/app';
/** How long a cold worker of the CI may take to load the whole app, coverage included. */
const LOADS_MS = 120_000;

// Not in the time of the first test: it alone took more than a test may on a busy worker, then every
// later test of the file failed on what it had left mounted. Not when this file is imported either:
// the mocks of a test file may read what it declares after its imports.
beforeAll(() => {
  const routes = getMockContext(ROUTES);
  routes.keys().forEach((route) => routes(route));
}, LOADS_MS);

/**
 * Starts the app on a new copy. Without `server`, the sync at launch answers an empty page: the
 * state is up to date. `renderRouter` turns the fake timers on.
 */
export async function renderApp({
  content,
  editions = [],
  shopping,
  follows,
  gestures,
  lessProposals = [],
  itemGestures: itemGesturesHeld,
  itemGestureServer,
  syncedAt,
  now = NOW,
  initialUrl = '/',
  openDb = async (db) => db,
  openQueue = async (db) => db,
  launch: prepareLaunch,
  server,
  writes: prepareWrites,
  news: prepareNews,
  stats: statsAnswer,
  themeChoice,
  keepThemeChoice = false,
  holdThemeChoice = false,
  cacheFiles,
  permission = 'granted',
  morningChoice,
  relaunch,
}: AppOptions = {}): Promise<App> {
  await cleanup();
  jest.useRealTimers();
  // Closed first: what the ended app still waited for can write nothing more.
  await relaunch?.db.close();
  await relaunch?.queueDb.close();
  const h = await setUp(relaunch?.folder);
  h.server.editions.kept = editions;
  h.server.shopping.kept = shopping ?? null;
  h.server.follows.kept = follows ?? null;
  h.server.gestures.kept = gestures ?? null;
  h.server.editions.lessProposals = lessProposals;
  h.server.itemGestures.kept = itemGesturesHeld ?? null;
  if (content !== undefined) {
    h.clock.ms = Date.parse(syncedAt ?? now);
    await syncLast(h, content, 'T1');
    // The shopping list and the editions come after the library.
    await h.engine.idle();
  }
  h.clock.ms = Date.parse(now);
  // The server's review date: every page answers it, until a test changes it.
  let reviewDate: Content = {
    lastReviewAt: content?.lastReviewAt,
    withoutReviewDate: content?.withoutReviewDate,
  };
  h.server.fallback = () => answers.page(lastPage({ ...reviewDate }, 'T2'));
  server?.(h.server);
  const health = new FakeHealth();
  const writes = new FakeWrites();
  prepareWrites?.(writes);
  answerUploadsWith(writes.receiveUpload);
  const news = new FakeNews();
  prepareNews?.(news);
  const itemGestures = new FakeItemGestures();
  if (itemGesturesHeld !== undefined) {
    itemGestures.gestures = itemGesturesHeld;
  }
  itemGestureServer?.(itemGestures);
  const stats = new FakeStats();
  if (statsAnswer !== undefined) {
    stats.answer = statsAnswer;
  }
  const client = createApiClient({
    baseUrl: TEST_SERVER_URL,
    token: TEST_TOKEN,
    fetch: (input) => {
      const request = input instanceof Request ? input : new Request(input);
      const { pathname } = new URL(request.url);
      if (pathname === '/api/stats') {
        return stats.handle(request);
      }
      if (pathname === '/api/news' || pathname.startsWith('/api/news/')) {
        return news.handle(request);
      }
      if (pathname === '/api/item-gestures') {
        return itemGestures.handle(request);
      }
      return pathname.startsWith('/api/') ? writes.handle(request) : health.handle(request);
    },
  });
  const engine = createSyncEngine({
    openDb: () => openDb(h.db),
    openQueue: () => openQueue(h.queueDb),
    client: h.server.client,
    // The app's own client: the replay's writes reach `writes`, as the management writes do.
    writeClient: client,
    ...imageOptions(),
    now: () => h.clock.ms,
  });
  mockApp.engine = engine;
  mockApp.menuChildren = [];
  mockApp.menuTitles = [];
  mockApp.client = client;
  mockApp.clipboard = '';
  mockApp.clipboardReads = 0;
  mockApp.openLibrary = null;
  resetZoom();

  const themeStore = keepThemeChoice
    ? themeChoiceMemory.store
    : resetThemeChoice(themeChoice ?? null);
  if (holdThemeChoice) {
    themeStore.hold();
  }
  const exportServer = relaunch?.export ?? resetFileSystem(cacheFiles);
  const picker = resetImagePicker();
  // The same phone on a relaunch: its notifications, its tasks and its choice are kept.
  const { notifications, tasks } = relaunch ?? resetNotifications();
  if (relaunch === undefined) {
    notifications.permission = permission;
  }
  const morningStore =
    relaunch === undefined ? resetMorningChoice(morningChoice ?? null) : currentMorningChoice();

  recordSearchCommands();
  recordAlerts();
  recordActionSheets();
  recordShareSheets();
  recordColorSchemes();
  jest.requireMock<{ setStringAsync: jest.Mock }>('expo-clipboard').setStringAsync.mockClear();
  keepAwakeMock().activateKeepAwakeAsync.mockClear();
  keepAwakeMock().deactivateKeepAwake.mockClear();
  scrollCommands();
  jest.useFakeTimers({ now: Date.parse(now) });
  const launch = resetLaunchScreen();
  prepareLaunch?.(launch);
  // First, as the entry of the app does (index.ts); then again, as `renderRouter` starts the clock
  // over, and the limit with it. The app lets it leave one frame later at the soonest.
  holdLaunchScreen();
  const router = await renderRouter(ROUTES, { initialUrl });
  holdLaunchScreen();
  launch.drawn();
  await settle();
  return {
    ...h,
    engine,
    health,
    stats,
    news,
    itemGestures,
    export: exportServer,
    picker,
    themeStore,
    notifications,
    tasks,
    morningStore,
    launch,
    writes,
    pathname: () => router.getPathname(),
    syncs: async (next, token = 'T9') => {
      if ('lastReviewAt' in next || 'withoutReviewDate' in next) {
        reviewDate = { lastReviewAt: next.lastReviewAt, withoutReviewDate: next.withoutReviewDate };
      }
      h.server.answer(answers.page(lastPage({ ...reviewDate, ...next }, token)));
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

export type Host = NonNullable<typeof screen.root>;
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

/** How many sets of tabs are mounted: one, or a navigation stacked a second one over the first. */
export function tabSets(): number {
  return hosts((node) => node.type === 'RNSTabsHostIOS').length;
}

/** The titles of the native tabs. */
export function tabTitles(): unknown[] {
  return tabHosts().map((node) => node.props.title);
}

/** The tab iOS is asked to show. */
export function shownTab(): TabName {
  const key: unknown = tabsHost().props.navStateRequest.selectedScreenKey;
  return key === '(library)' ? 'library' : 'today';
}

/** Whether iOS is asked to hide the tab bar. */
export function tabsHidden(): boolean {
  return tabsHost().props.tabBarHidden === true;
}

/** What a tab draws, its bars included: every tab is mounted at launch. */
export function inTab(name: TabName): Queries {
  const tab = tabHosts().find((node) => String(node.props.nativeID).includes(`(${name})`));
  return within(only(tab === undefined ? [] : [tab], `tab ${name}`));
}

/** What the screen on top of a tab's stack draws, its bar included: those below it stay mounted. */
export function inTop(name: TabName): Queries {
  return within(topScreen(name));
}

function topScreen(name: TabName): Host {
  const tab = tabHosts().find((node) => String(node.props.nativeID).includes(`(${name})`));
  const screens = tab === undefined ? [] : hosts((node) => node.type === 'RNSScreen', tab);
  return only(screens.slice(-1), `screen in the tab ${name}`);
}

/** What the bar of the screen on top of a tab's stack asks of iOS. */
export function topBar(name: TabName): Record<string, unknown> {
  const [header] = hosts((node) => node.type === 'RNSScreenStackHeaderConfig', topScreen(name));
  return { ...header?.props };
}

/** What iOS 26 lays between that bar and the page under it. */
export function topScrollEdge(name: TabName): unknown {
  return topScreen(name).props.topScrollEdgeEffect;
}

/** The title of the native header of the screen on top of a tab's stack. */
export function topTitle(name: TabName): unknown {
  return topBar(name).title;
}

/** The native items at the right of the bar of the screen on top of a tab's stack, in reading order. */
export function topBarItems(name: TabName): NativeHeaderItem[] {
  const items = topBar(name).headerRightBarButtonItems as NativeHeaderItem[] | undefined;
  return (items ?? []).toReversed();
}

/** The lines of the menu of that bar, in order; a submenu is its title, then its own lines. */
export function topMenu(name: TabName): MenuLine[] {
  const lineOf = ({ title, items }: NativeMenuLine): MenuLine =>
    items === undefined ? title : [title, items.map(lineOf)];
  return topBarItems(name).flatMap((item) => (item.menu?.items ?? []).map(lineOf));
}

export type MenuLine = string | [title: string, lines: MenuLine[]];

/**
 * What the status bar is written in, asked as iOS does: of the screen on top of the root stack, a sheet
 * aside. It never asks further than the tabs, nor `StatusBar` of React Native, which counts in a `Modal`
 * only (`ModalStatusBar`).
 */
export function statusBar(): unknown {
  const [root] = hosts((node) => node.type === 'RNSScreenStack');
  const screens = (root?.children ?? []).filter(
    (node): node is Host =>
      typeof node !== 'string' &&
      // `RNSModalScreen` for one over the whole screen, as « Organiser ».
      ['RNSScreen', 'RNSModalScreen'].includes(node.type) &&
      node.props.stackPresentation !== 'formSheet',
  );
  return only(screens.slice(-1), 'screen of the root').props.statusBarStyle;
}

/** Opens a list of the library, as a press on what names it does. */
export async function openList(...asked: Parameters<OpenLibrary>): Promise<void> {
  const { openLibrary } = mockApp;
  if (openLibrary === null) {
    throw new Error('No screen of the app opens a list yet');
  }
  await act(async () => openLibrary(...asked));
  await settle();
}

/** Unfolds every category, « Types » and « Tags » on the shelves, one press after the other. */
export async function unfoldAll(): Promise<void> {
  const folded = () =>
    hosts(
      (node) =>
        node.props.accessibilityState?.expanded === false &&
        typeof node.props.onClick === 'function',
      topScreen('library'),
    );
  for (let [row] = folded(); row !== undefined; [row] = folded()) {
    await press(row);
  }
}

/** The list shown in the library: the one on top of its stack. */
function shownList(): Host {
  const tab = only(
    tabHosts().filter((node) => String(node.props.nativeID).includes('(library)')),
    'tab library',
  );
  return only(hosts((node) => node.props.testID === 'library-list', tab).slice(-1), 'list');
}

/** The list shown in the library, its header included, without the native bar. */
export function inLibraryList(): Queries {
  return within(shownList());
}

const titleOfRow = (row: Host) => labelOf(row).split(', ')[0] ?? '';

/** The titles of the items listed, in order; the captures to send above them are none. */
export function listedTitles(): string[] {
  return hosts((node) => node.props.testID === 'item-row', shownList()).map(titleOfRow);
}

/** What the list shown in the library lists under a reading status of its sheet, by title. */
export async function listedUnder(status: 'À lire' | 'En cours' | 'Lu'): Promise<string[]> {
  await press(inTop('library').getAllByRole('button', { name: 'Filtrer' })[0]!);
  await press(screen.getByRole('button', { name: status }));
  await press(screen.getByRole('button', { name: 'OK' }));
  return listedTitles().sort((a, b) => a.localeCompare(b, 'fr'));
}

export type ShownBand = { title: string; count: number; items: string[] };

/** The bands of the list shown, in order, each with its number and the items listed under it. */
export function shownBands(): ShownBand[] {
  const bands: ShownBand[] = [];
  const isBand = (node: Host) => node.props.testID === 'band';
  for (const node of hosts((n) => isBand(n) || n.props.testID === 'item-row', shownList())) {
    if (isBand(node)) {
      const [title = '', count] = allTexts(node).map(textOf);
      bands.push({ title, count: Number(count), items: [] });
    } else {
      bands.at(-1)?.items.push(titleOfRow(node));
    }
  }
  return bands;
}

/** The filters written above the list shown, in order. */
export function activeFilters(): string[] {
  return hosts((node) => node.props.testID === 'active-filter', shownList()).map(labelOf);
}

function labelOf(node: Host): string {
  return String(node.props.accessibilityLabel ?? '');
}

export async function press(element: Host): Promise<void> {
  await fireEvent.press(element);
  await settle(50);
}

/** Presses a tab of the native tab bar, as iOS tells it: none while it is hidden (`followLink`). */
export async function pressTab(name: TabName): Promise<void> {
  if (tabsHidden()) {
    throw new Error(`The tabs are hidden: ${name} cannot be pressed`);
  }
  await act(async () => {
    tabsHost().props.onTabSelected({
      nativeEvent: { selectedScreenKey: `(${name})`, provenance: 1, actionOrigin: 'user' },
    });
  });
  await settle(50);
}

/** Goes to a screen as a link of the app does: the way to the other tab where the bar is hidden. */
export async function followLink(href: Href): Promise<void> {
  await act(async () => router.navigate(href));
  await settle(50);
}

/**
 * Types a text in a native search bar, as iOS tells it: the one of the library's screen on top of
 * its stack, or the one of the sheet shown above the tabs (the last drawn).
 */
export async function typeSearch(
  text: string,
  bar: 'library' | 'sheet' = 'library',
): Promise<void> {
  const isBar = (node: Host) => node.type === 'RNSSearchBar';
  const tab = tabHosts().find((node) => String(node.props.nativeID).includes('(library)'));
  const found = only(hosts(isBar, bar === 'library' ? tab : undefined).slice(-1), 'search bar');
  await act(async () => {
    found.props.onChangeText({ nativeEvent: { text } });
  });
}

/** The native search bar of the library's screen on top of its stack, and the header it is in. */
export function searchBarProps(): Record<string, unknown> & { header: Record<string, unknown> } {
  const top = topScreen('library');
  const [bar] = hosts((node) => node.type === 'RNSSearchBar', top);
  const [header] = hosts((node) => node.type === 'RNSScreenStackHeaderConfig', top);
  return { ...bar?.props, header: { ...header?.props } };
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

/** Scrolls the list shown in the library down until `rows` items are drawn, or no more comes. */
export async function scrollDown(rows: number = Infinity): Promise<void> {
  let height = 0;
  for (let drawn = -1; drawn !== listedTitles().length && drawn < rows;) {
    drawn = listedTitles().length;
    const list = shownList();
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
    height = await layOut(shownList(), height / ROW_HEIGHT);
  }
}

/** Scrolls the list shown in the library to `y`, without drawing more rows. */
export async function scrollTo(y: number): Promise<void> {
  await fireEvent.scroll(shownList(), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 400, height: 100_000 },
      layoutMeasurement: { width: 400, height: SCREEN_HEIGHT },
    },
  });
}

/** The height of every native header drawn, its large title and search included, as iOS tells it. */
export async function setHeaderHeight(headerHeight: number): Promise<void> {
  const screenHosts = hosts((node) => node.type === 'RNSScreen');
  await act(async () => {
    for (const host of screenHosts) {
      host.props.onHeaderHeightChange?.({ nativeEvent: { headerHeight } });
    }
  });
  await settle(200);
}

/** The scroll commands sent since the last call: `y` by a list, `x` by a row of chips. */
export function scrollCommands(): unknown[] {
  // React Native's jest setup replaces ScrollView by a class whose scrollTo is one jest function.
  const { scrollTo: command } = (
    ScrollView as unknown as { prototype: { scrollTo: jest.Mock<void, [unknown]> } }
  ).prototype;
  const sent = command.mock.calls.map(([args]) => args);
  command.mockClear();
  return sent;
}

/** Pulls the list shown in the library down, as iOS tells it. */
export async function pullLibrary(): Promise<void> {
  await fireEvent(shownList(), 'refresh');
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

export type DrawnIcon = {
  symbol: unknown;
  colour: unknown;
  size: number;
  /** The colour of the square behind it; null when it is bare. */
  square: unknown;
};

/** The icon of a category drawn under `root` (a row, a card, a screen); null without one. */
export function categoryIconIn(root: Host): DrawnIcon | null {
  const [icon] = hosts((node) => node.props.testID === 'category-icon', root);
  const [symbol] = icon === undefined ? [] : hosts((node) => /SymbolModule/.test(node.type), icon);
  if (icon === undefined || symbol === undefined) {
    return null;
  }
  return {
    symbol: symbol.props.name,
    colour: symbol.props.tintColor,
    size: Number(symbol.props.size),
    square: styleOf(icon).backgroundColor ?? null,
  };
}

/** Every text drawn by the app, or under `root`. */
export function allTexts(root: Host | null = screen.root): Host[] {
  return hosts((node) => node.type === 'Text', root);
}

/**
 * What the eye reads under `root`, in order, for `textOf`: every text, one whose number rolls
 * (`OdometerText`) as the single one it is read as.
 */
export function readTexts(root: Host | null = screen.root): Host[] {
  const rolling = hosts(isRolling, root).map((whole) => ({
    whole,
    parts: new Set(allTexts(whole)),
  }));
  return hosts((node) => node.type === 'Text' || isRolling(node), root).filter((node) =>
    rolling.every(({ parts }) => !parts.has(node)),
  );
}

const isRolling = (node: Host) => node.props.testID === 'odometer-text';

/** The titles of the native headers drawn, in order. */
export function headerTitles(): unknown[] {
  return hosts((node) => node.type === 'RNSScreenStackHeaderConfig').map(
    (node) => node.props.title,
  );
}

/** The tint of the native tab bar. */
export function tabBarTint(): unknown {
  return tabsHost().props.tabBarTintColor;
}

type AccessibilityAction = { name: string; label?: string };

function accessibilityActionsOf(element: Host): AccessibilityAction[] {
  return (element.props.accessibilityActions as AccessibilityAction[] | undefined) ?? [];
}

/** The labels of the accessibility actions of a row, as VoiceOver offers them. */
export function actionsOf(element: Host): string[] {
  return accessibilityActionsOf(element).map((action) => action.label ?? action.name);
}

/** Chooses an accessibility action of a row by its label, as VoiceOver does. */
export async function chooseAction(element: Host, label: string): Promise<void> {
  const action = accessibilityActionsOf(element).find((a) => (a.label ?? a.name) === label);
  if (action === undefined) {
    throw new Error(`No action ${label} on the row, only ${actionsOf(element).join(', ')}`);
  }
  await fireEvent(element, 'accessibilityAction', { nativeEvent: { actionName: action.name } });
  await settle(50);
}

export type ShownAlert = { title: string; message?: string; buttons: AlertButton[] };
export type ShownPrompt = ShownAlert & { defaultValue?: string };

const shown: { alerts: ShownAlert[]; prompts: ShownPrompt[] } = { alerts: [], prompts: [] };

/** Records the native alerts and prompts, which jest does not draw. */
function recordAlerts(): void {
  shown.alerts = [];
  shown.prompts = [];
  jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
    shown.alerts.push({
      title: title ?? '',
      message: message ?? undefined,
      buttons: buttons ?? [{ text: 'OK' }],
    });
  });
  jest
    .spyOn(Alert, 'prompt')
    .mockImplementation((title, message, callbackOrButtons, _type, defaultValue) => {
      shown.prompts.push({
        title: title ?? '',
        message: message ?? undefined,
        buttons: Array.isArray(callbackOrButtons) ? callbackOrButtons : [],
        defaultValue,
      });
    });
}

/** The alerts shown since the app started, in order. */
export function alertsShown(): ShownAlert[] {
  return [...shown.alerts];
}

/** The prompts shown since the app started, in order. */
export function promptsShown(): ShownPrompt[] {
  return [...shown.prompts];
}

function buttonOf(dialog: ShownAlert | undefined, text: string): AlertButton {
  const button = dialog?.buttons.find((b) => b.text === text);
  if (dialog === undefined || button === undefined) {
    throw new Error(`No button ${text} on the last dialog`);
  }
  return button;
}

/** Presses a button of the last alert. */
export async function pressAlertButton(text: string): Promise<void> {
  const button = buttonOf(shown.alerts.at(-1), text);
  await act(async () => {
    button.onPress?.();
  });
  await settle(50);
}

/** Types `value` in the last prompt and presses one of its buttons. */
export async function answerPrompt(value: string, text: string): Promise<void> {
  const button = buttonOf(shown.prompts.at(-1), text);
  await act(async () => {
    // The buttons of a prompt receive the typed text.
    (button.onPress as ((typed: string) => void) | undefined)?.(value);
  });
  await settle(50);
}

export type ShownActionSheet = {
  title?: string;
  options: string[];
  /** The option drawn in red, if any. */
  destructive?: string;
};

const actionSheets: { sheet: ShownActionSheet; choose: (index: number) => void }[] = [];

/** Records the native action sheets, which jest does not draw. */
function recordActionSheets(): void {
  actionSheets.length = 0;
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(({ title, options, destructiveButtonIndex }, callback) => {
      const destructive =
        typeof destructiveButtonIndex === 'number' ? options[destructiveButtonIndex] : undefined;
      actionSheets.push({ sheet: { title, options, destructive }, choose: callback });
    });
}

/** The action sheets shown since the app started, in order. */
export function actionSheetsShown(): ShownActionSheet[] {
  return actionSheets.map(({ sheet }) => sheet);
}

/** Chooses an option of the last action sheet. */
export async function chooseInActionSheet(option: string): Promise<void> {
  const last = actionSheets.at(-1);
  const index = last?.sheet.options.indexOf(option) ?? -1;
  if (last === undefined || index < 0) {
    throw new Error(`No option ${option} on the last action sheet`);
  }
  await act(async () => last.choose(index));
  await settle(50);
}

/**
 * The `style` given to each child of the context menu since the app started. The menu's link (a
 * Radix `Slot`) keeps a plain object only: an array or a function is dropped on iOS.
 */
export function menuChildStyles(): unknown[] {
  return mockApp.menuChildren.map((props) => props.style);
}

/**
 * The `style` given to each child of the context menu whose `testID` is `testID`, since the app
 * started: one per drawing of that child.
 */
export function menuChildStylesOf(testID: string): unknown[] {
  return mockApp.menuChildren
    .filter((props) => props.testID === testID)
    .map((props) => props.style);
}

/**
 * The accessibility label of each child of the context menu whose `testID` is `testID`, since the app
 * started: one per drawing of that child, to count what is drawn again.
 */
export function menuLabelsOf(testID: string): string[] {
  return mockApp.menuTitles
    .filter((menu) => menu.testID === testID)
    .map(({ label }) => String(label));
}

/**
 * The titles of the native menu drawn last around the child whose `testID` is `testID`, in order;
 * null when none was drawn. Jest draws no native menu: this is what it was given.
 */
export function menuTitlesOf(testID: string): string[] | null {
  const drawn = mockApp.menuTitles.filter((menu) => menu.testID === testID);
  return drawn.at(-1)?.titles ?? null;
}

/**
 * The titles of the native menu drawn last around the child whose accessibility label starts with
 * `label`, in order; null when none was drawn.
 */
export function menuTitlesLabelled(label: string): string[] | null {
  return lastMenuLabelled(label)?.titles ?? null;
}

/** What is written above the actions of the native menu of the child labelled `label…`: the AI's reason. */
export function menuHeadingLabelled(label: string): string | undefined {
  return lastMenuLabelled(label)?.heading;
}

/** The titles of the actions greyed in the native menu of the child labelled `label…`, in order. */
export function menuDisabledLabelled(label: string): string[] {
  return (lastMenuLabelled(label)?.actions ?? [])
    .filter((action) => action.disabled === true)
    .map((action) => action.title);
}

/** Chooses an action of the native menu of the child labelled `label…`, as the long press does. */
export async function chooseInMenu(label: string, title: string): Promise<void> {
  const action = lastMenuLabelled(label)?.actions.find((one) => one.title === title);
  if (action === undefined) {
    throw new Error(`No menu action ${title} on ${label}`);
  }
  await act(async () => action.onPress());
  await settle(50);
}

function lastMenuLabelled(label: string) {
  return mockApp.menuTitles.filter((menu) => String(menu.label).startsWith(label)).at(-1);
}

/** The fiche's « ⋯ » menu, drawn as plain buttons in jest. */
export function ficheMenu(): Queries {
  return within(screen.getByTestId('fiche-menu'));
}

/** Chooses an action of the fiche's menu by its title. */
export async function chooseFromMenu(title: string): Promise<void> {
  await press(ficheMenu().getByRole('button', { name: title }));
}

/** Goes back, as the back button of the bar does. */
export async function goBack(): Promise<void> {
  const { router } = jest.requireActual<typeof import('expo-router')>('expo-router');
  await act(async () => router.back());
  await settle(50);
}

/** Ends the transition to the screen shown, as iOS tells it (`viewDidAppear`): jest never does. */
export async function endTransition(): Promise<void> {
  const shown = hosts((node) => node.type === 'RNSScreen' && node.props['aria-hidden'] !== true);
  await act(async () => shown.forEach(({ props }) => props.onAppear?.({ nativeEvent: {} })));
  await settle(50);
}

/** The screen on top of the stack of the tab shown, and the one it covers. */
export function coveredScreen(): { top: Host; below: Host } {
  const tab = tabHosts().find((node) => String(node.props.nativeID).includes(`(${shownTab()})`));
  const [below, top] = hosts((node) => node.type === 'RNSScreen', tab).slice(-2);
  if (below === undefined || top === undefined) {
    throw new Error('The screen shown covers no other');
  }
  return { top, below };
}

/** The screen just opened covers the one below it, as iOS tells it to both. */
export async function endOpening(): Promise<void> {
  const { top, below } = coveredScreen();
  await act(async () => {
    below.props.onDisappear({ nativeEvent: {} });
    top.props.onAppear({ nativeEvent: {} });
  });
  await settle(50);
}

/** iOS starts to close the screen on top: its back button, or a finger that may still let go. */
export async function startReturn(): Promise<void> {
  const { top, below } = coveredScreen();
  await act(async () => {
    top.props.onWillDisappear({ nativeEvent: {} });
    below.props.onWillAppear({ nativeEvent: {} });
  });
  await settle(50);
}

/** The finger that pulled the screen on top lets it go too soon: iOS tells that screen alone. */
export async function callOffReturn(): Promise<void> {
  const { top } = coveredScreen();
  await act(async () => top.props.onGestureCancel({ nativeEvent: {} }));
  await settle(50);
}

/** The screen on top is closed, as iOS tells the app; with `goBack`, the app closes it itself. */
export async function endReturn(): Promise<void> {
  const { top, below } = coveredScreen();
  await act(async () => {
    top.props.onDismissed({ nativeEvent: { dismissCount: 1 } });
    below.props.onAppear({ nativeEvent: {} });
  });
  await settle(50);
}

/**
 * Swipes the sheet shown above the tabs down, as iOS tells it: closed, or, while its screen prevents
 * its removal, the attempt alone (`presentationControllerDidAttemptToDismiss`, `RNSScreen.mm`).
 */
export async function swipeSheetDown(): Promise<void> {
  const sheets = hosts((node) => node.props.stackPresentation === 'formSheet');
  const { props } = only(sheets.slice(-1), 'sheet');
  if (props.gestureEnabled === false) {
    return;
  }
  await act(async () => {
    const event = { nativeEvent: { dismissCount: 1 } };
    if (props.preventNativeDismiss) {
      props.onNativeDismissCancelled(event);
    } else {
      props.onDismissed(event);
    }
  });
  await settle(50);
}

/** What the system clipboard holds from now on. */
export function fillClipboard(content: ClipboardContent): void {
  mockApp.clipboard = content;
}

/** How many times the app read the content of the clipboard since it started. */
export function clipboardReads(): number {
  return mockApp.clipboardReads;
}

/** Shows the keyboard over the bottom `height` points of the screen, or hides it (0), as iOS tells. */
export async function moveKeyboard(height: number): Promise<void> {
  const screenY = Dimensions.get('window').height - height;
  await act(async () => {
    DeviceEventEmitter.emit('keyboardWillChangeFrame', {
      endCoordinates: { screenX: 0, screenY, width: 400, height: height || 336 },
    });
  });
}

/** The texts given to the system clipboard since the app started. */
export function clipboardTexts(): string[] {
  const { setStringAsync } = jest.requireMock<{ setStringAsync: jest.Mock }>('expo-clipboard');
  return setStringAsync.mock.calls.map(([text]) => String(text));
}

type KeepAwakeMock = { activateKeepAwakeAsync: jest.Mock; deactivateKeepAwake: jest.Mock };

function keepAwakeMock(): KeepAwakeMock {
  return jest.requireMock<KeepAwakeMock>('expo-keep-awake');
}

/** Each call keeping the screen awake (`activate`) or letting it sleep (`deactivate`), in order. */
export function keepAwakeCalls(): { call: 'activate' | 'deactivate'; tag: unknown }[] {
  const { activateKeepAwakeAsync, deactivateKeepAwake } = keepAwakeMock();
  const calls = [
    ...activateKeepAwakeAsync.mock.calls.map(([tag], index) => ({
      call: 'activate' as const,
      tag,
      order: activateKeepAwakeAsync.mock.invocationCallOrder[index]!,
    })),
    ...deactivateKeepAwake.mock.calls.map(([tag], index) => ({
      call: 'deactivate' as const,
      tag,
      order: deactivateKeepAwake.mock.invocationCallOrder[index]!,
    })),
  ];
  return calls.sort((a, b) => a.order - b.order).map(({ call, tag }) => ({ call, tag }));
}

/** The text content of a drawn text, its nested texts included. */
export function textOf(node: Host | string): string {
  if (typeof node === 'string') {
    return node;
  }
  // The ten digits that turn over each digit of a number (`Odometer`).
  if (node.props.testID === 'odometer-strip') {
    return '';
  }
  const text = node.children.map(textOf).join('');
  return isRolling(node) ? text.replaceAll('\u00a0', ' ') : text;
}

/** Every text the app draws, or draws under `root`, one per line: what a reader can see. */
export function screenText(root: Host | null = screen.root): string {
  return allTexts(root).map(textOf).join('\n');
}

export type FicheLayout = {
  /** The bottom of the template in the content. */
  templateBottom: number;
  /** The height of the scroll view, what the bars cover included. */
  height?: number;
  /** What the status bar and the native header cover at its top. */
  headerHeight?: number;
  /** What the native tab bar covers at its bottom. */
  tabBarHeight?: number;
  /** The bottom of the fiche's own header (path, title, tags) in the content. */
  titleBottom?: number;
  /** The top of the template in the content: what the places of its sections are counted from. */
  templateTop?: number;
};

const FICHE_WIDTH = 400;

/** What the native tab bar covers at the bottom of the screens of a tab, as iOS tells it. */
export async function setTabBarHeight(bottom: number, height: number): Promise<void> {
  await setSafeArea({ bottom, height });
}

/**
 * What the status bar and the tab bar cover of a window `height` points high, as iOS tells it. `inTabs`:
 * what is covered at the bottom of a screen of the tabs, when it is not `bottom`: while they are there,
 * iOS tells more to these screens than to what is around them.
 */
export async function setSafeArea({
  top = 0,
  bottom = 0,
  inTabs = bottom,
  height,
}: {
  top?: number;
  bottom?: number;
  inTabs?: number;
  height: number;
}): Promise<void> {
  const isProvider = (node: Host) => node.type === 'RNCSafeAreaProvider';
  const ofTabs = new Set(tabHosts().flatMap((tab) => hosts(isProvider, tab)));
  // The first one is the root itself, which no query finds.
  const providers = [screen.root, ...hosts(() => true)].filter((node) => node !== null);
  await act(async () => {
    for (const host of providers.filter(isProvider)) {
      host.props.onInsetsChange?.({
        nativeEvent: {
          insets: { top, right: 0, bottom: ofTabs.has(host) ? inTabs : bottom, left: 0 },
          frame: { x: 0, y: 0, width: FICHE_WIDTH, height },
        },
      });
    }
  });
}

/** Lays the fiche shown out, as iOS does: its bars, then its parts, the template last. */
export async function layOutFiche({
  templateBottom,
  height = SCREEN_HEIGHT,
  headerHeight = 0,
  tabBarHeight = 0,
  titleBottom = 0,
  templateTop = 0,
}: FicheLayout) {
  await setTabBarHeight(tabBarHeight, height);
  await setHeaderHeight(headerHeight);
  const layout = (y: number, h: number) => ({
    nativeEvent: { layout: { x: 0, y, width: FICHE_WIDTH, height: h } },
  });
  await tellEach('fiche-header', 'layout', layout(0, titleBottom));
  await tellEach('fiche-scroll', 'layout', layout(0, height));
  await tellEach('fiche-template', 'layout', layout(templateTop, templateBottom - templateTop));
  await settle(50);
}

/** Sends an event to a view of the fiche: of each fiche, when the two tabs show one. */
async function tellEach(testID: string, event: string, ...values: unknown[]): Promise<void> {
  for (const view of screen.getAllByTestId(testID)) {
    await fireEvent(view, event, ...values);
  }
}

/**
 * Lays sections of the fiche shown out, by their key (`outlineOf`, `belowOf`), after `layOutFiche`:
 * those of the template from its top, those below it from the top of the content, as iOS tells them.
 * `contentHeight` is where the content ends, its free room at the bottom included.
 */
export async function layOutSections(
  tops: Record<string, number>,
  { contentHeight }: { contentHeight?: number } = {},
): Promise<void> {
  if (contentHeight !== undefined) {
    await tellEach('fiche-scroll', 'contentSizeChange', FICHE_WIDTH, contentHeight);
  }
  for (const [key, y] of Object.entries(tops)) {
    await tellEach(`fiche-anchor-${key}`, 'layout', {
      nativeEvent: { layout: { x: 0, y, width: FICHE_WIDTH, height: 100 } },
    });
  }
  await settle(50);
}

/**
 * Scrolls the fiche shown to `y` as a finger does: a drag, then the scroll event. Its
 * `contentInset` is zero whatever the bars cover: React Native sends the scroll view's own inset,
 * never the one iOS adjusts (`_scrollViewMetrics` of RCTScrollViewComponentView.mm).
 */
export async function scrollFiche(
  y: number,
  { height = SCREEN_HEIGHT, drag = true } = {},
): Promise<void> {
  const scroll = screen.getByTestId('fiche-scroll');
  if (drag) {
    await fireEvent(scroll, 'scrollBeginDrag');
  }
  await fireEvent.scroll(scroll, {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentInset: { top: 0, bottom: 0, left: 0, right: 0 },
      layoutMeasurement: { width: FICHE_WIDTH, height },
      contentSize: { width: FICHE_WIDTH, height: 100_000 },
    },
  });
  await settle(50);
}

/**
 * The percentage the fiche shows: on the ring of its reading bar or, without one, on the thin bar under
 * the native bar, never on both. Hidden from VoiceOver, either is decorative.
 */
export function ficheProgress(): unknown {
  const shown = screen.getByTestId(/^(progress-ring|fiche-progress)$/, {
    includeHiddenElements: true,
  });
  return shown.props.accessibilityValue?.now;
}

/** What `Share.share` resolves with. */
type ShareAction = Awaited<ReturnType<typeof Share.share>>;

type ShownShareSheet = {
  content: ShareContent;
  /** Closes the sheet as iOS tells it: shared to a target, or dismissed. */
  close: (action: ShareAction) => void;
};

const shareSheets: ShownShareSheet[] = [];

/** Records the share sheets, which jest does not draw: each stays open until the test closes it. */
function recordShareSheets(): void {
  shareSheets.length = 0;
  jest.spyOn(Share, 'share').mockImplementation(
    (content) =>
      new Promise<ShareAction>((resolve) => {
        shareSheets.push({ content, close: resolve });
      }),
  );
}

/** What each share sheet opened since the app started was given, in order. */
export function shareSheetsShown(): ShareContent[] {
  return shareSheets.map((sheet) => sheet.content);
}

/** Closes the last share sheet: dismissed, or shared to a target. */
export async function closeShareSheet(shared = false): Promise<void> {
  const sheet = shareSheets.at(-1);
  if (sheet === undefined) {
    throw new Error('No share sheet is open');
  }
  await act(async () => {
    sheet.close({
      action: shared ? Share.sharedAction : Share.dismissedAction,
      activityType: undefined,
    });
  });
  await settle(50);
}

const colorSchemes: string[] = [];

/** Records what the app tells iOS to draw: jest has no native appearance module. */
function recordColorSchemes(): void {
  colorSchemes.length = 0;
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation((scheme) => {
    colorSchemes.push(scheme);
  });
}

/** The appearances the app gave iOS since it started (`unspecified`: the override removed). */
export function colorSchemesSet(): string[] {
  return [...colorSchemes];
}
