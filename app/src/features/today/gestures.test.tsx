// The swipes, the long-press menu and the VoiceOver actions on a card of « À lire » (item-gestures,
// reading-gestures design D6 to D11). On the app's real routes, a real copy and a real queue; every
// title is fictitious.
import { screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { focused, pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, techArticleFiche } from '@/features/fiche/__fixtures__/fiche';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { heldCopy } from '@/features/library/__fixtures__/heldCopy';
import { writeAnswers } from '@/testing/fakeWrites';
import { readingServer } from '@/testing/readingServer';
import {
  headerTitles,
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
import { letGo, takeCard } from '@/testing/pan';
import tokens from '@/ui/theme/tokens.json';

import {
  frontTitle,
  items,
  nextTitle,
  pileTitles,
  placeShown,
  pressNext,
  queued,
  sideWord,
  swipeCard,
  unanswered,
} from './__fixtures__/reading';

const { light } = tokens.colors;

const today = () => inTab('today');

/** The card in front, of the item of this title, as one button. */
const card = (title: string) => today().getByRole('button', { name: new RegExp(`^${title}, `) });

const isPinned = (title: string) =>
  within(card(title)).queryByLabelText('Épinglé', { includeHiddenElements: true }) !== null;

/** The writes have no network: they wait in the queue. */
const offline: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.networkOff = true;
  },
};

const progressBodies = (app: App, item: Item) =>
  app.writes.requests
    .filter(({ method, path }) => method === 'PUT' && path === `/api/items/${item.id}/progress`)
    .map(({ body }) => body);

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
    expect([frontTitle(), placeShown()]).toEqual(['Élément 1', '1 sur 5']);

    expect(sideWord('right')).toEqual({ word: 'Lu', colour: light.accent });
    await swipeCard('right', 0.4);

    expect(await pileTitles()).toEqual([2, 3, 4, 5, 6].map((n) => `Élément ${n}`));
    expect(await queued(app)).toEqual([
      { itemId: six[0]!.id, kind: 'reading', body: { read_status: 'read' } },
    ]);
  });

  test('A swipe to the left pins the item', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    expect(sideWord('left')).toEqual({ word: 'Épingler', colour: light.warning });
    await swipeCard('left');

    expect(frontTitle()).toBe('Élément 1');
    expect(isPinned('Élément 1')).toBe(true);
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'pin', body: { is_pinned: true } },
    ]);
  });

  test('A short swipe on a card does nothing', async () => {
    const app = await renderApp({ content: { items: items(1) }, ...offline });

    await swipeCard('right', 0.25);

    expect(frontTitle()).toBe('Élément 1');
    expect(await queued(app)).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('A side of « À lire » set to none does not move', async () => {
    const app = await renderApp({
      content: { items: items(1) },
      itemGestures: { right: 'read', left: 'none' },
      ...offline,
    });

    // That it does not move is proven on the brick (`ui/motion/CardDeck.test.tsx`).
    expect(sideWord('left')).toBeNull();
    await swipeCard('left');

    expect(frontTitle()).toBe('Élément 1');
    expect(await queued(app)).toEqual([]);
  });

  test('The setting of « À lire » chosen on the other iPhone is used', async () => {
    await renderApp({
      content: { items: items(1) },
      itemGestures: { right: 'pin', left: 'read' },
      ...offline,
    });

    expect(sideWord('right')?.word).toBe('Épingler');
    await swipeCard('right');

    expect(isPinned('Élément 1')).toBe(true);
  });

  test('A card of « À lire » thrown does the action of its side', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    await takeCard(1 / 6);
    await letGo(1_000);
    await settle();

    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'reading', body: { read_status: 'read' } },
    ]);
  });

  test('A card goes off by the side it was swiped to', async () => {
    const two = items(2);
    const app = await renderApp({
      content: { items: two },
      itemGestures: { right: 'pin', left: 'read' },
      ...offline,
    });

    await swipeCard('right');
    expect([frontTitle(), isPinned('Élément 1')]).toEqual(['Élément 1', true]);
    await swipeCard('left');

    expect([frontTitle(), nextTitle()]).toEqual(['Élément 2', null]);
    expect(await queued(app)).toEqual([
      { itemId: two[0]!.id, kind: 'pin', body: { is_pinned: true } },
      { itemId: two[0]!.id, kind: 'reading', body: { read_status: 'read' } },
    ]);
  });
});

describe('Each action of a card does what its name says', () => {
  test('A swipe on a pinned item unpins it', async () => {
    const item = anItem({ title: 'Élément 1', is_pinned: true });
    const app = await renderApp({ content: { items: [item] }, ...offline });
    expect(isPinned('Élément 1')).toBe(true);

    expect(sideWord('left')?.word).toBe('Ne plus épingler');
    await swipeCard('left');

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

    expect(sideWord('right')).toEqual({ word: 'Annoter', colour: light.textMuted });
    await swipeCard('right');

    expect(app.pathname()).toBe(`/annotations/${item!.id}`);
    expect(toastText()).toBeNull();
    expect(await queued(app)).toEqual([]);
    // Under the sheet: the card is still in front.
    expect(frontTitle()).toBe('Élément 1');
  });

  test('A swipe opens the correction sheet', async () => {
    const [item] = items(1);
    const app = await renderApp({
      content: { items: [item!] },
      itemGestures: { right: 'read', left: 'correct' },
      ...offline,
    });

    expect(sideWord('left')).toEqual({ word: 'Corriger', colour: light.textMuted });
    await swipeCard('left');

    expect(app.pathname()).toBe(`/filing/${item!.id}`);
    expect(headerTitles()).toContain('Corriger');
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

    await swipeCard('right');
    expect(frontTitle()).toBe('Élément 2');
    await swipeCard('left');

    expect([frontTitle(), placeShown()]).toEqual(['Élément 2', null]);
    expect(isPinned('Élément 2')).toBe(true);
    expect(await queued(app)).toEqual([
      { itemId: two[0]!.id, kind: 'reading', body: { read_status: 'read' } },
      { itemId: two[1]!.id, kind: 'pin', body: { is_pinned: true } },
    ]);
  });
});

describe('Read and pin say what they did, with « Annuler »', () => {
  test('A read is undone', async () => {
    const server = readingServer(anItem({ title: 'Élément 1' }));
    const app = await renderApp({ content: { items: [server.item()] }, ...server.options });

    await swipeCard('right');
    expect(toastText()).toBe('Lu.');
    expect(frontTitle()).toBeNull();
    await pressUndo();
    await settle();
    app.engine.requestReplay();
    await settle();
    await settle();

    expect(frontTitle()).toBe('Élément 1');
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

    await swipeCard('right');
    await pressUndo();
    await settle();
    app.writes.networkOff = false;
    app.writes.fallback = () => writeAnswers.ok(item);
    app.engine.requestReplay();
    await settle();

    expect(frontTitle()).toBe('Élément 1');
    expect(progressBodies(app, item!)).toEqual([{ read_status: 'to_read' }]);
  });

  test('A pin is undone', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    await swipeCard('left');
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

    await swipeCard('left');

    expect(toastText()).toBe('Plus épinglé.');
    expect(toastUndo()).not.toBeNull();
  });

  test('« Annuler » pressed at once brings the card back', async () => {
    const copy = heldCopy();
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, openDb: copy.openDb, ...offline });

    copy.hold();
    await swipeCard('right');
    // Gone, the block not read again yet: its place is kept.
    expect(toastText()).toBe('Lu.');
    expect(frontTitle()).toBeNull();
    expect(today().getByText('À lire')).toBeVisible();
    await pressUndo();

    expect(frontTitle()).toBe('Élément 1');
    copy.release();
    await settle();
    expect(frontTitle()).toBe('Élément 1');
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'unread', body: { read_status: 'to_read' } },
    ]);
  });
});

describe('A write the iPhone cannot keep says so', () => {
  test.each([1, 2])('A card that could not be marked read comes back, of %i', async (count) => {
    const queue = { broken: true };
    await renderApp({
      content: { items: items(count) },
      openQueue: async (db) => brokenWhen(db, queue),
      ...offline,
    });

    await swipeCard('right');

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(toastText()).toBeNull();
    expect(frontTitle()).toBe('Élément 1');
    expect(placeShown()).toBe(count === 1 ? null : '1 sur 2');
  });

  test('« Annuler » of a pin that cannot be queued says so', async () => {
    const queue = { broken: false };
    await renderApp({
      content: { items: items(1) },
      openQueue: async (db) => brokenWhen(db, queue),
      ...offline,
    });
    await swipeCard('left');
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

    await takeCard(-0.5);
    expect(sideWord('left')?.word).toBe('Épingler');
    await app.syncs({ items: [{ ...item!, is_pinned: true }] });
    expect(sideWord('left')?.word).toBe('Ne plus épingler');
    await letGo();
    await settle();

    expect(isPinned('Élément 1')).toBe(false);
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'pin', body: { is_pinned: false } },
    ]);
  });

  test('A card read elsewhere during its swipe does nothing', async () => {
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    await takeCard(0.5);
    await app.syncs({ items: [{ ...item!, read_status: 'read', read_progress: 1 }] });

    expect(frontTitle()).toBeNull();
    expect(await queued(app)).toEqual([]);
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

    expect(frontTitle()).toBe('Élément 2');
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

describe('VoiceOver reads the card in front and reaches its actions', () => {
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

    expect([frontTitle(), nextTitle()]).toEqual(['Élément 2', 'Élément 3']);
    expect(focused()).toEqual([card('Élément 2').props.accessibilityLabel]);
  });

  test('The focus goes to the first card after the last', async () => {
    await renderApp({ content: { items: items(2) }, ...offline });
    await pressNext();
    expect(placeShown()).toBe('2 sur 2');
    focused();

    await chooseAction(card('Élément 2'), 'Marquer comme lu');
    await settle();

    expect(frontTitle()).toBe('Élément 1');
    expect(focused()).toEqual([card('Élément 1').props.accessibilityLabel]);
  });

  test('« Suivante » takes VoiceOver to the next card', async () => {
    await renderApp({ content: { items: items(3) }, ...offline });
    focused();

    await chooseAction(card('Élément 1'), 'Suivante');
    await settle();

    expect(focused()).toEqual([card('Élément 2').props.accessibilityLabel]);
    expect(card('Élément 2').props.accessibilityValue).toEqual({ text: '2 sur 3' });
  });

  test('« Annuler » takes VoiceOver back to the card', async () => {
    await renderApp({ content: { items: items(2) }, ...unanswered });
    await chooseAction(card('Élément 1'), 'Marquer comme lu');
    await settle();
    focused();

    await pressUndo();
    await settle();

    expect(focused()).toEqual([card('Élément 1').props.accessibilityLabel]);
  });

  test('« Annuler » takes VoiceOver back to the card, the last one too', async () => {
    await renderApp({ content: { items: items(1) }, ...unanswered });
    await chooseAction(card('Élément 1'), 'Marquer comme lu');
    await settle();
    expect(today().queryByText('À lire')).toBeNull();
    focused();

    await pressUndo();
    await settle();

    expect(focused()).toEqual([card('Élément 1').props.accessibilityLabel]);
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
    expect(sideWord('left')?.word).toBe('Épingler');
    await swipeCard('left');

    expect(isPinned(title)).toBe(true);
  });

  test('A card read under reduced motion leaves without sliding', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const [item] = items(1);
    const app = await renderApp({ content: { items: [item!] }, ...offline });

    await swipeCard('right');

    // How it fades where it is: `ui/motion/CardDeck.test.tsx`.
    expect(frontTitle()).toBeNull();
    expect(await queued(app)).toEqual([
      { itemId: item!.id, kind: 'reading', body: { read_status: 'read' } },
    ]);
  });
});

describe('A private item is dealt with like the others', () => {
  test('A private item swiped read sends only its reading write', async () => {
    const server = readingServer(anItem({ title: 'Élément privé', is_private: true }));
    const app = await renderApp({ content: { items: [server.item()] }, ...server.options });
    const id = server.item().id;

    await swipeCard('right');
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
