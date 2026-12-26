// The swipes, the long-press menu and the VoiceOver actions on a card of « À lire » (item-gestures,
// reading-gestures design D6 to D11). On the app's real routes, a real copy and a real queue; every
// title is fictitious.
import { screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Animated } from 'react-native';

import { focused, pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, techArticleFiche } from '@/features/fiche/__fixtures__/fiche';
import { anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { heldCopy } from '@/features/library/__fixtures__/heldCopy';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  alertsShown,
  chooseAction,
  chooseInMenu,
  goBack,
  inTab,
  menuDisabledLabelled,
  menuTitlesLabelled,
  renderApp,
  settle,
  shownTab,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { offsetOf, releaseSwipe, startSwipe, SWIPE_WIDTH, underSwipe } from '@/testing/swipe';
import tokens from '@/ui/theme/tokens.json';

const { light } = tokens.colors;

const today = () => inTab('today');

/** The card of the item of this title, as one button. */
const card = (title: string) => today().getByRole('button', { name: new RegExp(`^${title}, `) });

/** The titles of the cards of « À lire », in order. */
const readingTitles = () =>
  today()
    .queryAllByRole('button', { name: /^Élément/ })
    .map((one) => String(one.props.accessibilityLabel).split(', ')[0] ?? '');

const isPinned = (title: string) =>
  within(card(title)).queryByLabelText('Épinglé', { includeHiddenElements: true }) !== null;

/** « Élément 1 », the newest, to « Élément n », each with its fiche. */
const items = (count: number): Item[] =>
  Array.from({ length: count }, (_, i) =>
    anItem({
      title: `Élément ${i + 1}`,
      created_at: `2026-11-${String(20 - i).padStart(2, '0')}T09:00:00Z`,
    }),
  );

/** The writes of the queue, as they will be sent. */
const queued = async (app: App) =>
  (await app.queue.pending()).map(({ itemId, kind, body }) => ({ itemId, kind, body }));

/** The writes have no network: they wait in the queue. */
const offline: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.networkOff = true;
  },
};

/** Neither the syncs nor the writes are answered. */
const unanswered: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  ...offline,
};

const progressBodies = (app: App, item: Item) =>
  app.writes.requests
    .filter(({ method, path }) => method === 'PUT' && path === `/api/items/${item.id}/progress`)
    .map(({ body }) => body);

/**
 * A server that holds `held` and applies to it the reading writes it receives, as the contract
 * says (`editing.UpdateReading`): « Lu » reads it, « Non lu » brings it back to read with nothing
 * of its reading. Each sync answers it as it is.
 */
function followingServer(held: Item) {
  let item = held;
  const options: Pick<AppOptions, 'server' | 'writes'> = {
    server: (server) => {
      server.fallback = () => answers.page(lastPage({ items: [item] }, 'T3'));
    },
    writes: (writes) => {
      writes.fallback = ({ method, path, body }) => {
        if (method === 'PUT' && path === `/api/items/${item.id}/progress`) {
          const status = (body as { read_status?: string }).read_status;
          if (status === 'read') {
            const now = '2026-12-03T09:05:00Z';
            item = {
              ...item,
              read_status: 'read',
              read_progress: 1,
              read_at: now,
              read_progress_at: now,
            };
          } else if (status === 'to_read') {
            item = {
              ...item,
              read_status: 'to_read',
              read_progress: 0,
              read_at: null,
              read_progress_at: null,
            };
          }
        }
        return writeAnswers.ok(item);
      };
    },
  };
  return { options, item: () => item };
}

/** Swipes the card of this item and lets go; false when the card did not take the touch. */
async function swipeCard(title: string, side: 'right' | 'left', share = 0.5): Promise<boolean> {
  const taken = await startSwipe(card(title), side, share);
  await releaseSwipe();
  return taken;
}

/** « Annuler » in the message; null without it. */
const toastUndo = () =>
  screen.queryByTestId('toast') === null
    ? null
    : within(screen.getByTestId('toast')).queryByRole('button', { name: 'Annuler' });

/** The queue, whose writes fail while `queue.broken`. */
function brokenWhen(db: CacheDb, queue: { broken: boolean }): CacheDb {
  const { db: faulty, faults } = faultyDb(db);
  faults.beforeWrite = () => {
    if (queue.broken) {
      throw new Error('Injected failure');
    }
  };
  return faulty;
}

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('A swipe beyond a third of a card does the action of its side', () => {
  test('A swipe to the right marks the item read', async () => {
    const six = items(6);
    const app = await renderApp({ content: { items: six }, ...offline });
    expect(readingTitles()).toEqual([
      'Élément 1',
      'Élément 2',
      'Élément 3',
      'Élément 4',
      'Élément 5',
    ]);

    expect(await startSwipe(card('Élément 1'), 'right', 0.4)).toBe(true);
    expect(underSwipe()).toEqual({ word: 'Lu', colour: light.accent });
    await releaseSwipe();

    expect(readingTitles()).toEqual([
      'Élément 2',
      'Élément 3',
      'Élément 4',
      'Élément 5',
      'Élément 6',
    ]);
    expect(await queued(app)).toEqual([
      { itemId: six[0]!.id, kind: 'reading', body: { read_status: 'read' } },
    ]);
  });

  test('A swipe to the left pins the item', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    expect(await startSwipe(card('Élément 1'), 'left', 0.5)).toBe(true);
    expect(underSwipe()).toEqual({ word: 'Épingler', colour: light.warning });
    await releaseSwipe();

    expect(readingTitles()).toEqual(['Élément 1']);
    expect(isPinned('Élément 1')).toBe(true);
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'pin', body: { is_pinned: true } },
    ]);
  });

  test('A short swipe on a card does nothing', async () => {
    // The card goes straight back: jest does not run what the native side animates.
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app = await renderApp({ content: { items: items(1) }, ...offline });

    await swipeCard('Élément 1', 'right', 0.25);

    expect(offsetOf(card('Élément 1'))).toBe(0);
    expect(readingTitles()).toEqual(['Élément 1']);
    expect(await queued(app)).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('A side of « À lire » set to none does not move', async () => {
    const app = await renderApp({
      content: { items: items(1) },
      itemGestures: { right: 'read', left: 'none' },
      ...offline,
    });

    expect(await swipeCard('Élément 1', 'left')).toBe(false);

    expect(offsetOf(card('Élément 1'))).toBe(0);
    expect(await queued(app)).toEqual([]);
  });

  test('The setting of « À lire » chosen on the other iPhone is used', async () => {
    await renderApp({
      content: { items: items(1) },
      itemGestures: { right: 'pin', left: 'read' },
      ...offline,
    });

    await startSwipe(card('Élément 1'), 'right', 0.5);
    expect(underSwipe()?.word).toBe('Épingler');
    await releaseSwipe();

    expect(isPinned('Élément 1')).toBe(true);
  });
});

describe('Each action of a card does what its name says', () => {
  test('A swipe on a pinned item unpins it', async () => {
    const item = anItem({ title: 'Élément 1', is_pinned: true });
    const app = await renderApp({ content: { items: [item] }, ...offline });
    expect(isPinned('Élément 1')).toBe(true);

    await startSwipe(card('Élément 1'), 'left', 0.5);
    expect(underSwipe()?.word).toBe('Ne plus épingler');
    await releaseSwipe();

    expect(isPinned('Élément 1')).toBe(false);
    expect(await queued(app)).toEqual([
      { itemId: item.id, kind: 'pin', body: { is_pinned: false } },
    ]);
  });

  test('A swipe opens the annotations sheet', async () => {
    const [item] = items(1);
    const app = await renderApp({
      content: { items: [item!] },
      itemGestures: { right: 'annotate', left: 'pin' },
      ...offline,
    });

    await startSwipe(card('Élément 1'), 'right', 0.5);
    expect(underSwipe()).toEqual({ word: 'Annoter', colour: light.textMuted });
    await releaseSwipe();

    expect(app.pathname()).toBe(`/annotations/${item!.id}`);
    expect(toastText()).toBeNull();
    expect(await queued(app)).toEqual([]);
    // Under the sheet, which hides Aujourd'hui from VoiceOver: the card is still at its place.
    expect(
      today().getByRole('button', { name: /^Élément 1, /, includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  test('A swipe opens the correction sheet', async () => {
    const [item] = items(1);
    const app = await renderApp({
      content: { items: [item!] },
      itemGestures: { right: 'read', left: 'correct' },
      ...offline,
    });

    await startSwipe(card('Élément 1'), 'left', 0.5);
    expect(underSwipe()).toEqual({ word: 'Corriger', colour: light.textMuted });
    await releaseSwipe();

    expect(app.pathname()).toBe(`/filing/${item!.id}`);
    expect(toastText()).toBeNull();
    expect(await queued(app)).toEqual([]);
  });

  test.each([
    ['Annoter', 'annotations'],
    ['Corriger…', 'filing'],
  ])('« %s » touched twice in the menu opens one sheet', async (title, sheet) => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    await chooseInMenu('Élément 1,', title);
    await chooseInMenu('Élément 1,', title);
    expect(app.pathname()).toBe(`/${sheet}/${item!.id}`);
    await goBack();

    expect(app.pathname()).toBe('/');
  });

  test('Read and pin work without network', async () => {
    const two = items(2);
    const app = await renderApp({ content: { items: two }, ...unanswered });

    await swipeCard('Élément 1', 'right');
    await swipeCard('Élément 2', 'left');

    expect(readingTitles()).toEqual(['Élément 2']);
    expect(isPinned('Élément 2')).toBe(true);
    expect(await queued(app)).toEqual([
      { itemId: two[0]!.id, kind: 'reading', body: { read_status: 'read' } },
      { itemId: two[1]!.id, kind: 'pin', body: { is_pinned: true } },
    ]);
  });
});

describe('Read and pin say what they did, with « Annuler »', () => {
  test('A read is undone', async () => {
    const server = followingServer(anItem({ title: 'Élément 1' }));
    const app = await renderApp({ content: { items: [server.item()] }, ...server.options });

    await swipeCard('Élément 1', 'right');
    expect(toastText()).toBe('Lu.');
    expect(readingTitles()).toEqual([]);
    await pressUndo();
    await settle();
    app.engine.requestReplay();
    await settle();
    await settle();

    expect(readingTitles()).toEqual(['Élément 1']);
    expect(progressBodies(app, server.item())).toEqual([
      { read_status: 'read' },
      { read_status: 'to_read' },
    ]);
    expect(server.item()).toMatchObject({
      read_status: 'to_read',
      read_progress: 0,
      read_at: null,
      read_progress_at: null,
    });
  });

  test('A read undone without network sends nothing that reads it', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...unanswered });

    await swipeCard('Élément 1', 'right');
    await pressUndo();
    await settle();
    app.writes.networkOff = false;
    app.writes.fallback = () => writeAnswers.ok(item);
    app.engine.requestReplay();
    await settle();

    expect(readingTitles()).toEqual(['Élément 1']);
    expect(progressBodies(app, item!)).toEqual([{ read_status: 'to_read' }]);
  });

  test('A pin is undone', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    await swipeCard('Élément 1', 'left');
    expect(toastText()).toBe('Épinglé.');
    await pressUndo();
    await settle();

    expect(isPinned('Élément 1')).toBe(false);
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'pin', body: { is_pinned: false } },
    ]);
  });

  test('An unpin says it', async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Élément 1', is_pinned: true })] },
      ...offline,
    });

    await swipeCard('Élément 1', 'left');

    expect(toastText()).toBe('Plus épinglé.');
    expect(toastUndo()).not.toBeNull();
  });

  test('« Annuler » pressed at once brings the card back', async () => {
    const copy = heldCopy();
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, openDb: copy.openDb, ...offline });

    copy.hold();
    await swipeCard('Élément 1', 'right');
    // Slid out, the block not read again yet: what it did shows where it was.
    expect(toastText()).toBe('Lu.');
    expect(underSwipe()?.word).toBe('Lu');
    await pressUndo();

    expect(underSwipe()).toBeNull();
    expect(offsetOf(card('Élément 1'))).toBe(0);
    copy.release();
    await settle();
    expect(readingTitles()).toEqual(['Élément 1']);
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'unread', body: { read_status: 'to_read' } },
    ]);
  });
});

describe('A write the iPhone cannot keep says so', () => {
  test('a read that cannot be queued says so, and the card comes back', async () => {
    const queue = { broken: true };
    await renderApp({
      content: { items: items(1) },
      openQueue: async (db) => brokenWhen(db, queue),
      ...offline,
    });

    await swipeCard('Élément 1', 'right');

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(toastText()).toBeNull();
    expect(readingTitles()).toEqual(['Élément 1']);
    expect(underSwipe()).toBeNull();
  });

  test('« Annuler » of a pin that cannot be queued says so', async () => {
    const queue = { broken: false };
    await renderApp({
      content: { items: items(1) },
      openQueue: async (db) => brokenWhen(db, queue),
      ...offline,
    });
    await swipeCard('Élément 1', 'left');
    expect(toastText()).toBe('Épinglé.');

    queue.broken = true;
    await pressUndo();
    await settle();

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(isPinned('Élément 1')).toBe(true);
  });
});

describe('The action is the one the card shows at the release', () => {
  test('An item pinned on the other iPhone during the swipe is unpinned', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    await startSwipe(card('Élément 1'), 'left', 0.5);
    expect(underSwipe()?.word).toBe('Épingler');
    await app.syncs({ items: [{ ...item!, is_pinned: true }] });
    expect(underSwipe()?.word).toBe('Ne plus épingler');
    await releaseSwipe();

    expect(isPinned('Élément 1')).toBe(false);
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'pin', body: { is_pinned: false } },
    ]);
  });

  test('A card read elsewhere during its swipe does nothing', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });
    const scrolls = () => today().getByTestId('today-screen').props.scrollEnabled;

    await startSwipe(card('Élément 1'), 'right', 0.5);
    expect(scrolls()).toBe(false);
    await app.syncs({ items: [{ ...item!, read_status: 'read', read_progress: 1 }] });

    expect(readingTitles()).toEqual([]);
    expect(await queued(app)).toEqual([]);
    expect(scrolls()).toBe(true);
  });
});

describe('A long press on a card gives every action', () => {
  test('The menu marks an item read when no side does', async () => {
    await renderApp({
      content: { items: items(2) },
      itemGestures: { right: 'none', left: 'none' },
      ...offline,
    });

    await chooseInMenu('Élément 1,', 'Marquer comme lu');
    await settle();

    expect(readingTitles()).toEqual(['Élément 2']);
    expect(toastText()).toBe('Lu.');
    expect(toastUndo()).not.toBeNull();
  });

  test('The menu of a card names the current state', async () => {
    await renderApp({
      content: { items: [anItem({ title: 'Élément 1', is_pinned: true })] },
      ...unanswered,
    });

    expect(menuTitlesLabelled('Élément 1,')).toEqual([
      'Ouvrir',
      'Ne plus épingler',
      'Annoter',
      'Marquer comme lu',
      'Corriger…',
    ]);
    expect(menuDisabledLabelled('Élément 1,')).toEqual([]);
  });

  test('« Ouvrir » opens the fiche', async () => {
    const item = anAnalysedItem(techArticleFiche(), { title: 'Élément 1' });
    const app = await renderApp({ content: { items: [item] } });

    await chooseInMenu('Élément 1,', 'Ouvrir');

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(shownTab()).toBe('today');
  });
});

describe('VoiceOver reaches every action of a card without a swipe', () => {
  test('A card offers its actions to VoiceOver', async () => {
    await renderApp({ content: { items: items(1) }, ...offline });

    expect(card('Élément 1').props.role).toBe('button');
    expect(actionsOf(card('Élément 1'))).toEqual([
      'Épingler',
      'Annoter',
      'Marquer comme lu',
      'Corriger…',
    ]);
    await chooseAction(card('Élément 1'), 'Épingler');
    await settle();

    expect(isPinned('Élément 1')).toBe(true);
  });

  test('The focus goes to the card that took the place', async () => {
    await renderApp({ content: { items: items(3) }, ...offline });
    focused();

    await chooseAction(card('Élément 1'), 'Marquer comme lu');
    await settle();

    expect(readingTitles()).toEqual(['Élément 2', 'Élément 3']);
    expect(focused()).toEqual([card('Élément 2').props.accessibilityLabel]);
  });

  test('The focus goes to the title when the last card leaves', async () => {
    await renderApp({ content: { items: items(2) }, ...offline });
    focused();

    await chooseAction(card('Élément 2'), 'Marquer comme lu');
    await settle();

    expect(readingTitles()).toEqual(['Élément 1']);
    expect(focused()).toEqual(['À lire']);
  });

  test('the app moves no focus when the block goes with its last card', async () => {
    await renderApp({ content: { items: items(1) }, ...offline });
    focused();

    await chooseAction(card('Élément 1'), 'Marquer comme lu');
    await settle();

    expect(today().queryByText('À lire')).toBeNull();
    // iOS places it: neither a card nor the title is left.
    expect(focused()).toEqual([]);
  });
});

describe('A card swipes at any text size and with reduced motion', () => {
  test('A card swipes at an accessibility size', async () => {
    // Jest draws at an accessibility size (`fontScale` 2).
    const title = 'Élément au titre assez long pour tenir sur plus de trois lignes '
      .repeat(5)
      .trim();
    await renderApp({ content: { items: [anItem({ title })] }, ...offline });

    expect(within(card(title)).getByText(title).props.numberOfLines).toBeUndefined();
    await startSwipe(card(title), 'left', 0.5);
    expect(underSwipe()?.word).toBe('Épingler');
    await releaseSwipe();

    expect(isPinned(title)).toBe(true);
  });

  test('A card read under reduced motion leaves without sliding', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    await swipeCard('Élément 1', 'right');

    const slides = timing.mock.calls.filter(
      ([, config]) => Math.abs(Number(config.toValue)) === SWIPE_WIDTH,
    );
    expect(slides).toEqual([]);
    expect(readingTitles()).toEqual([]);
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'reading', body: { read_status: 'read' } },
    ]);
  });
});

describe('Swipes are offered on the cards of « À lire » only', () => {
  test('Reprendre la lecture has no swipe', async () => {
    const app = await renderApp({
      content: {
        items: [
          anItem({
            title: 'Élément en cours',
            read_status: 'in_progress',
            read_progress: 0.45,
            read_progress_at: '2026-12-02T20:00:00Z',
          }),
        ],
      },
      ...offline,
    });
    const resume = today().getByRole('button', { name: /^Reprendre la lecture/ });

    expect(await startSwipe(resume, 'right', 0.5)).toBe(false);
    expect(await queued(app)).toEqual([]);
  });
});

describe('A private item is dealt with like the others', () => {
  test('A private item swiped read sends only its reading write', async () => {
    const server = followingServer(anItem({ title: 'Élément privé', is_private: true }));
    const app = await renderApp({ content: { items: [server.item()] }, ...server.options });
    const id = server.item().id;

    await swipeCard('Élément privé', 'right');
    app.engine.requestReplay();
    await settle();

    const naming = app.writes.requests.filter(
      ({ path, body }) => path.includes(id) || JSON.stringify(body ?? null).includes(id),
    );
    expect(naming.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      { method: 'PUT', path: `/api/items/${id}/progress`, body: { read_status: 'read' } },
    ]);
  });
});
