// The swipe, the long-press menu and the VoiceOver actions of the card of « Reprendre la lecture »
// (item-gestures, fiche-read design D6 to D8). On the app's real routes, a real copy and a real
// queue; every title is fictitious. How the card is drawn: `ResumeCard.test.tsx`.
import { act, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { focused, pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, genericExample } from '@/features/fiche/__fixtures__/fiche';
import { heldCopy } from '@/features/library/__fixtures__/heldCopy';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { readingServer } from '@/testing/readingServer';
import {
  actionsOf,
  alertsShown,
  chooseAction,
  chooseInMenu,
  goBack,
  inTab,
  layOutFiche,
  listedUnder,
  menuDisabledLabelled,
  menuTitlesLabelled,
  openList,
  press,
  pressTab,
  renderApp,
  scrollFiche,
  settle,
  shownTab,
  type App,
} from '@/testing/renderApp';
import { offsetOf, releaseSwipe, startSwipe, underSwipe } from '@/testing/swipe';
import tokens from '@/ui/theme/tokens.json';

import { queued, readingTitles, unanswered } from './__fixtures__/reading';

const { light } = tokens.colors;
const LABEL = 'Reprendre la lecture, ';

const today = () => inTab('today');
const card = () => today().getByRole('button', { name: new RegExp(`^${LABEL}`) });
/** The item shown to resume, and how far it was read; null without any. */
const resumed = () => {
  const [found] = today().queryAllByRole('button', { name: new RegExp(`^${LABEL}`) });
  const label = String(found?.props.accessibilityLabel ?? '');
  return label === '' ? null : `${label.split(', ')[1]}, ${label.split(', ').at(-1)}`;
};
const heading = () => today().queryByText('Reprendre la lecture');

/** An item whose fiche was left in the middle, last read on this day of December. */
const left = (title: string, progress: number, day: number, overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title,
    read_status: 'in_progress',
    read_progress: progress,
    read_progress_at: `2026-12-0${day}T07:00:00Z`,
    ...overrides,
  });
const marees = (overrides: Partial<Item> = {}) => left('Les marées', 0.45, 3, overrides);
const phares = () => left('Les phares', 0.2, 2);

/** Swipes the card and lets go; false when it did not take the touch. */
async function swipeCard(side: 'right' | 'left', share = 0.5): Promise<boolean> {
  const taken = await startSwipe(card(), side, share);
  await releaseSwipe();
  return taken;
}

/** The queue is replayed, and the sync after it has ended. */
async function replayed(app: App): Promise<void> {
  app.engine.requestReplay();
  await settle();
  await settle();
}

const progressBodies = (app: App) =>
  app.writes.requests.filter(({ path }) => path.endsWith('/progress')).map(({ body }) => body);

/** What « Annuler » left is in « Reprendre la lecture » only, at rest. */
function expectGivenBack(): void {
  expect(resumed()).toBe('Les marées, laissé à 45 %');
  expect(offsetOf(card())).toBe(0);
  expect(underSwipe()).toBeNull();
  expect(readingTitles()).toEqual([]);
}

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('A swipe takes the card of « Reprendre la lecture » out', () => {
  test('A swipe takes a fiche out of Reprendre la lecture', async () => {
    const held = readingServer(marees());
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });

    expect(await startSwipe(card(), 'right', 0.4)).toBe(true);
    expect(underSwipe()).toEqual({ word: 'Ne plus reprendre', colour: light.accent });
    await releaseSwipe();
    await replayed(app);

    expect(app.pathname()).toBe('/');
    expect(heading()).toBeNull();
    expect(progressBodies(app)).toEqual([{ read_status: 'read' }]);
    await openList({ kind: 'all' });
    expect(await listedUnder('Lu')).toEqual(['Les marées']);
    expect(await listedUnder('En cours')).toEqual([]);
  });

  test('Both sides take it out whatever the setting', async () => {
    const app = await renderApp({
      content: { items: [marees()] },
      itemGestures: { right: 'none', left: 'none' },
      ...unanswered,
    });

    expect(await startSwipe(card(), 'left', 0.4)).toBe(true);
    expect(underSwipe()?.word).toBe('Ne plus reprendre');
    await releaseSwipe();

    expect(heading()).toBeNull();
    expect((await queued(app)).map(({ body }) => body)).toEqual([{ read_status: 'read' }]);
  });

  test('A short swipe keeps the fiche to resume', async () => {
    // The card goes straight back: jest does not run what the native side animates.
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app = await renderApp({ content: { items: [marees()] }, ...unanswered });

    expect(await swipeCard('right', 0.25)).toBe(true);

    expect(offsetOf(card())).toBe(0);
    expect(resumed()).toBe('Les marées, laissé à 45 %');
    expect(await queued(app)).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('The fiche left before takes the place of the one taken out', async () => {
    await renderApp({ content: { items: [phares(), marees()] }, ...unanswered });
    expect(resumed()).toBe('Les marées, laissé à 45 %');

    await swipeCard('right');

    expect(resumed()).toBe('Les phares, laissé à 20 %');
    expect(offsetOf(card())).toBe(0);
    expect(underSwipe()).toBeNull();
  });

  test('A fiche is taken out without network', async () => {
    const item = marees();
    const app = await renderApp({ content: { items: [item] }, ...unanswered });

    await swipeCard('left');
    expect(heading()).toBeNull();
    const again = await renderApp({ relaunch: app, ...unanswered });

    expect(heading()).toBeNull();
    expect(await queued(again)).toEqual([
      { itemId: item.id, kind: 'reading', body: { read_status: 'read' } },
    ]);
  });

  test('A fiche taken out does not come back when it is opened again', async () => {
    const held = readingServer(marees());
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });
    await swipeCard('right');
    await replayed(app);

    await openList({ kind: 'all' });
    await press(screen.getByRole('button', { name: /^Les marées, / }));
    await layOutFiche({ templateBottom: 3_000 });
    await scrollFiche(0.6 * 2_200);
    await goBack();
    await replayed(app);

    expect(held.item()).toMatchObject({ read_status: 'read', read_progress: 0.6 });
    expect(await listedUnder('En cours')).toEqual([]);
    await pressTab('today');
    expect(heading()).toBeNull();
  });

  test('The card to resume swipes at an accessibility size', async () => {
    // Jest draws at an accessibility size (`fontScale` 2).
    const title = 'Les marées et leur calendrier au fil des saisons '.repeat(6).trim();
    await renderApp({ content: { items: [marees({ title })] }, ...unanswered });

    expect(within(card()).getByText(title).props.numberOfLines).toBeUndefined();
    await startSwipe(card(), 'left', 0.5);
    expect(underSwipe()?.word).toBe('Ne plus reprendre');
    await releaseSwipe();

    expect(heading()).toBeNull();
  });

  test('A private item taken out sends only its reading write', async () => {
    const held = readingServer(marees({ is_private: true }));
    const { id } = held.item();
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });

    await swipeCard('right');
    await replayed(app);

    const naming = app.writes.requests.filter(
      ({ path, body }) => path.includes(id) || JSON.stringify(body ?? null).includes(id),
    );
    expect(naming.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      { method: 'PUT', path: `/api/items/${id}/progress`, body: { read_status: 'read' } },
    ]);
  });

  test('a card that cannot be taken out says so, and comes back', async () => {
    const failing = (db: CacheDb): CacheDb => {
      const { db: faulty, faults } = faultyDb(db);
      faults.beforeWrite = () => {
        throw new Error('Injected failure');
      };
      return faulty;
    };
    await renderApp({
      content: { items: [marees()] },
      openQueue: async (db) => failing(db),
      ...unanswered,
    });

    await swipeCard('right');

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(toastText()).toBeNull();
    expect(resumed()).toBe('Les marées, laissé à 45 %');
    expect(underSwipe()).toBeNull();
  });
});

describe('A long press on the card of « Reprendre la lecture » gives every action', () => {
  test('The menu of the card to resume', async () => {
    await renderApp({ content: { items: [marees()] }, ...unanswered });

    expect(menuTitlesLabelled(LABEL)).toEqual([
      'Ouvrir',
      'Épingler',
      'Annoter',
      'Marquer comme non lu',
      'Ne plus reprendre',
      'Corriger…',
    ]);
    expect(menuDisabledLabelled(LABEL)).toEqual([]);
  });

  test('Marquer comme non lu puts the fiche to resume back in À lire', async () => {
    const held = readingServer(marees());
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });

    await chooseInMenu(LABEL, 'Marquer comme non lu');
    await settle();

    expect(toastText()).toBe('Non lu.');
    expect(
      within(screen.getByTestId('toast')).getByRole('button', { name: 'Annuler' }),
    ).toBeVisible();
    expect(heading()).toBeNull();
    expect(readingTitles()).toEqual(['Les marées']);
    expect(progressBodies(app)).toEqual([{ read_status: 'to_read' }]);
  });

  test('Pinning the fiche to resume leaves its card at its place', async () => {
    await renderApp({ content: { items: [marees()] }, ...unanswered });

    await chooseInMenu(LABEL, 'Épingler');
    await settle();

    expect(toastText()).toBe('Épinglé.');
    expect(
      within(screen.getByTestId('toast')).getByRole('button', { name: 'Annuler' }),
    ).toBeVisible();
    expect(resumed()).toBe('Les marées, laissé à 45 %');
    expect(within(card()).getByLabelText('Épinglé', { includeHiddenElements: true })).toBeVisible();
    expect(offsetOf(card())).toBe(0);
  });

  test('Ouvrir opens the fiche to resume', async () => {
    const item = marees();
    const app = await renderApp({ content: { items: [item] }, ...unanswered });

    await chooseInMenu(LABEL, 'Ouvrir');
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(shownTab()).toBe('today');
    expect(screen.getByRole('button', { name: 'Reprendre à 45 %' })).toBeVisible();
  });
});

describe('VoiceOver takes a fiche out of « Reprendre la lecture » without a swipe', () => {
  test('The card to resume offers its actions to VoiceOver', async () => {
    await renderApp({ content: { items: [marees()] }, ...unanswered });

    expect(card().props.role).toBe('button');
    expect(card().props.accessibilityLabel).toMatch(/, laissé à 45 %$/);
    expect(actionsOf(card())).toEqual([
      'Épingler',
      'Annoter',
      'Marquer comme non lu',
      'Ne plus reprendre',
      'Corriger…',
    ]);
    await chooseAction(card(), 'Ne plus reprendre');
    await settle();

    expect(heading()).toBeNull();
  });

  test('The focus goes to the next card to resume', async () => {
    await renderApp({ content: { items: [marees(), phares()] }, ...unanswered });
    focused();

    await chooseAction(card(), 'Ne plus reprendre');
    await settle();

    expect(resumed()).toBe('Les phares, laissé à 20 %');
    expect(focused()).toEqual([card().props.accessibilityLabel]);
  });

  test('Nothing left to resume leaves the focus to iOS', async () => {
    await renderApp({
      content: { items: [marees(), anItem({ title: 'Élément 1' })] },
      ...unanswered,
    });
    focused();

    await chooseAction(card(), 'Ne plus reprendre');
    await settle();

    expect(heading()).toBeNull();
    expect(readingTitles()).toEqual(['Élément 1']);
    expect(focused()).toEqual([]);
  });
});

describe('« Annuler » gives back the place of the fiche to resume', () => {
  test('Annuler gives the place back', async () => {
    const held = readingServer(marees());
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });

    await swipeCard('right');
    expect(toastText()).toBe('Plus à reprendre.');
    await replayed(app);
    expect(held.item().read_status).toBe('read');
    await pressUndo();
    await replayed(app);

    expectGivenBack();
    expect(held.item()).toMatchObject({
      read_status: 'in_progress',
      read_progress: 0.45,
      read_at: null,
    });
    // Its fiche offers it too.
    await press(card());
    expect(screen.getByRole('button', { name: 'Reprendre à 45 %' })).toBeVisible();
  });

  test('Annuler after Marquer comme non lu gives the place back', async () => {
    const held = readingServer(marees());
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });

    await chooseInMenu(LABEL, 'Marquer comme non lu');
    await settle();
    await pressUndo();
    await replayed(app);

    expectGivenBack();
    expect(held.item()).toMatchObject({ read_status: 'in_progress', read_progress: 0.45 });
  });

  test('Annuler without network gives the place back', async () => {
    const held = readingServer(marees());
    const app = await renderApp({ content: { items: [held.item()] }, ...unanswered });

    await swipeCard('right');
    await pressUndo();
    await settle();
    expectGivenBack();

    app.writes.networkOff = false;
    held.options.writes(app.writes);
    held.options.server(app.server);
    await replayed(app);

    expect(progressBodies(app)).toEqual([{ read_status: 'to_read' }, { read_progress: 0.45 }]);
    expect(held.item()).toMatchObject({ read_status: 'in_progress', read_progress: 0.45 });
    expectGivenBack();
  });

  test('« Annuler » pressed at once brings the card back at rest', async () => {
    const copy = heldCopy();
    await renderApp({ content: { items: [marees()] }, openDb: copy.openDb, ...unanswered });

    copy.hold();
    await swipeCard('right');
    // Slid out, Aujourd'hui not read again yet: what it did shows where it was.
    expect(toastText()).toBe('Plus à reprendre.');
    expect(underSwipe()?.word).toBe('Ne plus reprendre');
    await pressUndo();

    expect(underSwipe()).toBeNull();
    expect(offsetOf(card())).toBe(0);
    copy.release();
    await settle();
    expectGivenBack();
  });

  // VoiceOver activates it twice, or a second gesture follows: the card is drawn until the copy is read.
  test.each(['Ne plus reprendre', 'Marquer comme non lu'])(
    'Annuler still gives the place back after a second gesture: « %s »',
    async (second) => {
      const copy = heldCopy();
      await renderApp({ content: { items: [marees()] }, openDb: copy.openDb, ...unanswered });

      copy.hold();
      await chooseAction(card(), 'Ne plus reprendre');
      await chooseAction(card(), second);
      await pressUndo();
      copy.release();
      await settle();

      expectGivenBack();
    },
  );

  test('a place measured on no analysis cannot be given back: the message has no « Annuler »', async () => {
    await renderApp({ content: { items: [marees({ analyzed_at: null })] }, ...unanswered });

    await swipeCard('right');

    expect(toastText()).toBe('Plus à reprendre.');
    expect(within(screen.getByTestId('toast')).queryByRole('button')).toBeNull();
    expect(heading()).toBeNull();
  });

  // The reading status does not change with the fiche (RG-62): it was read, it stays read.
  test.each(['Ne plus reprendre', 'Marquer comme non lu'])(
    'a new fiche that comes while « Annuler » shows is read, without the old place: « %s »',
    async (action) => {
      const held = readingServer(marees());
      const app = await renderApp({ content: { items: [held.item()] }, ...held.options });
      await chooseAction(card(), action);
      await replayed(app);

      held.holds({ ...held.item(), analyzed_at: '2026-12-03T08:30:00Z', read_progress: 0 });
      await act(() => app.engine.sync());
      await settle();
      await pressUndo();
      await replayed(app);

      expect(heading()).toBeNull();
      expect(readingTitles()).toEqual([]);
      expect(held.item()).toMatchObject({ read_status: 'read', read_progress: 0 });
    },
  );
});
