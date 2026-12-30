// The line of an event that opens its card by growing (card-opening, news-cards design D9, D10), on the
// app's real routes, a real copy and a real queue. The zoom is iOS's: what is proven here is what it is
// asked, and what the list is under the cards. Every title and medium is fictitious.
import { AccessibilityInfo } from 'react-native';

import { FollowServer, showFollowing } from '@/features/follow/__fixtures__/follow';
import { anEdition } from '@/features/offline/__fixtures__/builders';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { dragCards, letCardsGo, stopCards, turnTo, turnWith } from '@/testing/cards';
import { resetReducedMotion } from '@/testing/motion';
import {
  chooseInMenu,
  closesInto,
  endOpening,
  endReturn,
  endTransition,
  followLink,
  goBack,
  grownScreens,
  press,
  settle,
  startReturn,
  textOf,
  within,
} from '@/testing/renderApp';

import {
  DAY,
  showEdition,
  stories,
  story,
  storyTitles,
  swipe,
  today,
  top,
} from './__fixtures__/edition';
import { control } from './__fixtures__/keep';
import { shownTitle } from './__fixtures__/story';

const YESTERDAY = '2026-12-15';
const hidden = { includeHiddenElements: true };

/** The line of this event, under its card too: the page is then hidden from VoiceOver. */
const line = (title: string, page = today()) =>
  page.getByRole('button', { name: new RegExp(`^${title},`), ...hidden });
const hasDot = (title: string) => within(line(title)).queryByTestId('unread-dot', hidden) !== null;
const summary = () =>
  textOf(
    within(today().getByTestId('edition-head', hidden)).getByText(/événements/, hidden),
  ).replaceAll('\u00a0', ' ');

/** Shows the edition of the day before. */
async function openYesterday(): Promise<void> {
  await press(today().getByRole('button', { name: 'Matins précédents' }));
  await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
}
/** Closes the cards by their button, until the list is back. */
async function close(): Promise<void> {
  await goBack();
  await endTransition();
}
/** The queue, whose writes fail while `queue.broken`. */
function brokenWhen(inner: CacheDb, queue: { broken: boolean }): CacheDb {
  const { db, faults } = faultyDb(inner);
  faults.beforeWrite = () => {
    if (queue.broken) {
      throw new Error('Injected failure');
    }
  };
  return db;
}

/** Touches a line, until its card covers the page. */
async function open(title: string): Promise<void> {
  await press(story(title));
  await settle();
  await endOpening();
}

beforeEach(resetReducedMotion);

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The line of an event opens its card', () => {
  test('The line of an event grows into its card', async () => {
    const app = await showEdition([
      anEdition(DAY, { general: stories(2) }),
      anEdition(YESTERDAY, { general: stories(3, 'Hier') }),
    ]);

    await open('Actualité 2');
    expect(app.pathname()).toBe(`/editions/${DAY}/2`);
    expect(shownTitle()).toBe('Actualité 2');
    expect(closesInto()).toMatch(/^Actualité 2,/);
    // Into the head of its card, not into the whole screen.
    const head = () => within(top().getByTestId('zoom-target', hidden));
    expect(head().getByRole('header', { name: 'Actualité 2' })).toBeVisible();
    expect(head().queryByText('Phrase de Actualité 2.')).toBeNull();
    await turnTo(1);
    expect(head().getByRole('header', { name: 'Actualité 2', ...hidden })).toBeTruthy();
    await goBack();

    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
    await press(top().getByRole('button', { name: /^Hier 3,/ }));

    expect(app.pathname()).toBe(`/editions/${YESTERDAY}/3`);
    expect(shownTitle()).toBe('Hier 3');
    expect(closesInto()).toMatch(/^Hier 3,/);
    expect(grownScreens()).toEqual([
      `/editions/${DAY}/2`,
      `/editions/${YESTERDAY}`,
      `/editions/${YESTERDAY}/3`,
    ]);
  });

  test('cards made again for another edition hold no head that a line grew into', async () => {
    const app = await showEdition({ general: stories(3) });
    await open('Actualité 2');
    await turnTo(3);
    expect(top().getAllByTestId('zoom-target', hidden)).toHaveLength(1);

    // It gives its events the identifiers of the ones before.
    const again = { general: stories(3, 'Autre'), made_at: `${DAY}T08:00:00Z` };
    app.server.editions.kept = [anEdition(DAY, again)];
    await app.syncs({});
    expect(shownTitle()).toBe('Autre 3');
    expect(top().queryByTestId('zoom-target', hidden)).toBeNull();
    await turnTo(2);

    expect(top().queryByTestId('zoom-target', hidden)).toBeNull();
  });

  test('A line that grows keeps its gestures', async () => {
    const app = await showFollowing(new FollowServer());

    await swipe('Corval', 'right');
    expect(hasDot('Corval')).toBe(false);
    await chooseInMenu('Corval,', 'Suivre');
    await settle();
    expect(line('Corval').props.accessibilityLabel).toMatch(/, suivie/);
    expect(app.pathname()).toBe('/');

    await chooseInMenu('Corval,', 'Ouvrir');
    expect(shownTitle()).toBe('Corval');
    expect(grownScreens()).toEqual([]);
  });

  test('with reduced motion a line opens by a push', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app = await showEdition({ general: stories(2) });

    await press(story('Actualité 1'));

    expect(app.pathname()).toBe(`/editions/${DAY}/1`);
    expect(grownScreens()).toEqual([]);
  });

  test('A line touched at the end of a return opens', async () => {
    const app = await showEdition({ general: stories(3) });
    await open('Actualité 1');
    await startReturn();

    await press(line('Actualité 2'));
    expect(app.pathname()).toBe(`/editions/${DAY}/1`);
    await endReturn();

    expect(app.pathname()).toBe(`/editions/${DAY}/2`);
    expect(shownTitle()).toBe('Actualité 2');
    expect(grownScreens()).toEqual([`/editions/${DAY}/1`]);
    await goBack();
    await settle(2_000);
    expect(app.pathname()).toBe('/');
  });
});

describe('The edition keeps still while a line grows', () => {
  test('in Aujourd’hui, until the card covers the page', async () => {
    await showEdition({ general: stories(3) });
    expect(summary()).toMatch(/3 non lues$/);

    await press(story('Actualité 2'));
    await settle(1_000);
    expect([hasDot('Actualité 2'), summary()]).toEqual([
      true,
      expect.stringMatching(/3 non lues$/),
    ]);

    await endOpening();
    expect([hasDot('Actualité 2'), summary()]).toEqual([
      false,
      expect.stringMatching(/2 non lues$/),
    ]);
  });

  test('in a previous morning, and 1.5 s at the most when iOS tells nothing', async () => {
    await showEdition([anEdition(DAY), anEdition(YESTERDAY, { general: stories(3) })]);
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
    await settle(2_000);

    await press(top().getByRole('button', { name: /^Actualité 2,/ }));
    await settle(1_000);
    expect(hasDot('Actualité 2')).toBe(true);

    await settle(600);
    expect(hasDot('Actualité 2')).toBe(false);
  });
});

describe('The cards go back into the line of the event in front, or into none', () => {
  test('The cards never go back into the line of another event', async () => {
    await showEdition({ general: stories(3) });
    await open('Actualité 1');
    expect(closesInto()).toMatch(/^Actualité 1,/);
    await close();

    await open('Actualité 1');
    await turnTo(2);
    expect(closesInto()).toBeNull();
    await close();

    await open('Actualité 1');
    // Closed in the middle of a swipe, it is right too.
    await dragCards(1.6);
    expect(closesInto()).toBeNull();
    await letCardsGo(2);
    await stopCards();
    await turnTo(1);
    expect(closesInto()).toMatch(/^Actualité 1,/);
    await close();

    // Left, they hold nothing of the line of another event.
    await open('Actualité 2');
    expect(closesInto()).toMatch(/^Actualité 2,/);
  });

  test.each([
    ['« Revenir à la liste »', YESTERDAY, 'Revenir à la liste'],
    ['« J’ai terminé »', DAY, "J'ai terminé"],
  ])('nor does its last card, closed by %s, before iOS says it is', async (_what, date, button) => {
    const queue = { broken: false };
    await showEdition(
      date === DAY
        ? { general: stories(2) }
        : [anEdition(DAY), anEdition(YESTERDAY, { general: stories(2) })],
      { openQueue: async (db) => brokenWhen(db, queue) },
    );
    if (date !== DAY) {
      await openYesterday();
    }
    await press(top().getByRole('button', { name: /^Actualité 1,/ }));
    await settle();
    await endOpening();
    await turnTo(3);

    // Not kept as read: the lines are still there for the screen to go back into.
    queue.broken = true;
    await press(top().getByRole('button', { name: button }));
    // Its screen is gone for the app, and iOS asks for the line from now on.
    expect(top().queryByTestId('story-cards')).toBeNull();
    expect(line('Actualité 1')).toBeTruthy();
    expect(closesInto()).toBeNull();

    await endTransition();
    expect(closesInto()).toMatch(/^Actualité 1,/);
  });

  test('the line touched is freed even when iOS does not tell that the list is back', async () => {
    await showEdition({ general: stories(2) });
    await open('Actualité 1');
    await turnTo(2);
    await goBack();
    expect(closesInto()).toBeNull();

    await settle(1_600);

    expect(closesInto()).toMatch(/^Actualité 1,/);
  });

  test('nor do cards that others covered for a while', async () => {
    const app = await showEdition([
      anEdition(DAY, { general: stories(2) }),
      anEdition(YESTERDAY, { general: stories(3, 'Hier') }),
    ]);
    await openYesterday();
    await press(top().getByRole('button', { name: /^Hier 1,/ }));
    await settle();
    await endOpening();
    await turnTo(2);
    expect(closesInto()).toBeNull();

    // From the widget.
    await followLink(`/editions/${DAY}/1`);
    await settle();
    await endOpening();
    expect(shownTitle()).toBe('Actualité 1');
    await close();
    await settle(2_000);

    expect(app.pathname()).toBe(`/editions/${YESTERDAY}/2`);
    expect(closesInto()).toBeNull();
    await turnTo(1);
    expect(closesInto()).toMatch(/^Hier 1,/);
  });

  test('A dismissed event takes its card back into no line', async () => {
    const app = await showEdition({ general: stories(3) });
    await open('Actualité 1');
    await turnWith(() => press(control('Pas pour moi')));
    expect(shownTitle()).toBe('Actualité 2');

    await turnTo(1);
    expect(shownTitle()).toBe('Actualité 1');
    expect(closesInto()).toBeNull();
    await goBack();

    expect(app.pathname()).toBe('/');
    expect(storyTitles()).toEqual(['Actualité 2', 'Actualité 3']);
  });
});
