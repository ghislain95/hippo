// The swipes, the long-press menu and the VoiceOver actions on a line of the edition
// (edition-gestures, edition-redesign design D8, D9, D10). On the app's real routes, a real copy and
// a real queue; every title and medium is fictitious.
import { screen, within } from 'expo-router/testing-library';
import * as Haptics from 'expo-haptics';
import { AccessibilityInfo } from 'react-native';

import {
  aFollow,
  anEdition,
  anItem,
  genericFiche,
  type EditionStory,
} from '@/features/offline/__fixtures__/builders';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { writeAnswers } from '@/testing/fakeWrites';
import { anEvent, FollowServer, showFollowing } from '@/features/follow/__fixtures__/follow';
import {
  actionsOf,
  alertsShown,
  chooseAction,
  chooseInMenu,
  menuTitlesLabelled,
  press,
  settle,
  type App,
} from '@/testing/renderApp';
import {
  interruptSwipe,
  moveSwipe,
  offsetOf,
  releaseSwipe,
  startSwipe,
  underSwipe,
} from '@/testing/swipe';
import tokens from '@/ui/theme/tokens.json';

import {
  aStory,
  DAY,
  hasDot,
  pressUndo,
  showEdition,
  stories,
  story,
  storyTitles,
  swipe,
  titleColour,
  toastText,
  today,
  top,
} from './__fixtures__/edition';
import {
  accepts,
  aKeptItem,
  arvenel,
  captured,
  deletions,
  NewsServer,
  OCTET,
  refuses,
  showNews,
} from './__fixtures__/keep';

const { light } = tokens.colors;
const nb = '\u00a0';
/** The message shown, its no-break spaces plain. */
const message = () => toastText()?.replaceAll(nb, ' ') ?? null;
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

const queued = async (app: App) =>
  (await app.marks.all()).map(({ storyId, field, value }) => ({ storyId, field, value }));

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('A swipe beyond a third of the line does the action of its side', () => {
  test('A swipe to the right marks the event read', async () => {
    const app = await showEdition({ general: stories(3) });

    expect(await startSwipe(story('Actualité 2'), 'right', 0.4)).toBe(true);
    expect(underSwipe()).toEqual({ word: 'Lue', colour: light.accent });
    await releaseSwipe();

    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2', 'Actualité 3']);
    expect([hasDot('Actualité 1'), hasDot('Actualité 2'), hasDot('Actualité 3')]).toEqual([
      true,
      false,
      true,
    ]);
    expect(titleColour('Actualité 2')).toBe(light.textMuted);
    expect(await queued(app)).toEqual([{ storyId: 2, field: 'read', value: true }]);
  });

  test('A short swipe does nothing', async () => {
    // The line goes straight back: jest does not run what the native side animates.
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const app = await showEdition({ general: stories(2) });

    await swipe('Actualité 1', 'right', 0.25);

    expect(offsetOf(story('Actualité 1'))).toBe(0);
    expect(hasDot('Actualité 1')).toBe(true);
    expect(await queued(app)).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('A side set to none does not move', async () => {
    const app = await showEdition(
      { general: stories(2) },
      { gestures: { right: 'read', left: 'none' } },
    );

    expect(await swipe('Actualité 1', 'left')).toBe(false);

    expect(offsetOf(story('Actualité 1'))).toBe(0);
    expect(await queued(app)).toEqual([]);
  });

  test('The setting of the other iPhone is used', async () => {
    const app = await showFollowing(new FollowServer(), {
      gestures: { right: 'follow', left: 'dismiss' },
    });

    await startSwipe(story('Corval'), 'right', 0.5);
    expect(underSwipe()?.word).toBe('Suivre');
    await releaseSwipe();

    expect(message()).toBe('Suivie.');
    expect(app.server.follows.kept?.map(({ thread }) => thread[0]?.title)).toEqual(['Corval']);
    expect(story('Corval').props.accessibilityLabel).toMatch(/, suivie,/);
  });
});

describe('Each action toggles what the event already is', () => {
  test('A read event is made unread by the same swipe', async () => {
    await showEdition({ general: stories(2) });
    await swipe('Actualité 1', 'right');
    expect(hasDot('Actualité 1')).toBe(false);

    await startSwipe(story('Actualité 1'), 'right', 0.5);
    expect(underSwipe()?.word).toBe('Non lue');
    await releaseSwipe();

    expect(hasDot('Actualité 1')).toBe(true);
    expect(message()).toBe('Non lue.');
  });

  test('A swipe keeps the article proposed', async () => {
    const app = await showNews(
      new NewsServer(),
      [arvenel([accepts('Octet'), accepts('La Dune')], [2], [2])],
      { gestures: { right: 'keep', left: 'dismiss' } },
    );

    await swipe('Arvenel', 'right');
    await settle();

    expect(captured(app).map(({ body }) => body)).toEqual([
      {
        url: 'https://ladune.example.com/a',
        is_private: false,
        client_id: expect.any(String),
        source: 'rss',
      },
    ]);
    expect(story('Arvenel').props.accessibilityLabel).toMatch(/, gardée/);
    expect(message()).toBe('Gardée : La Dune, fiche la nuit prochaine.');
  });

  test('A swipe on a followed event stops it', async () => {
    const step = aStory('Port de Lorme', {
      follow: { id: 'F1', since: '2026-12-10', previous: null },
    });
    const follow = aFollow({ id: 'F1', title: 'Port de Lorme' });
    const app = await showFollowing(
      new FollowServer({
        follows: [follow],
        editions: [anEdition(DAY, { followed: [step], general: stories(1) })],
      }),
      { gestures: { right: 'follow', left: 'dismiss' } },
    );

    await startSwipe(story('Port de Lorme'), 'right', 0.5);
    expect(underSwipe()?.word).toBe('Ne plus suivre');
    await releaseSwipe();
    await settle();

    expect(message()).toBe('Plus suivie.');
    expect(app.server.follows.kept?.[0]?.stopped_at).not.toBeNull();
  });

  test('A swipe dismisses an event', async () => {
    const app = await showEdition({ general: stories(3) });

    await startSwipe(story('Actualité 2'), 'left', 0.5);
    expect(underSwipe()).toEqual({ word: 'Pas pour moi', colour: light.textMuted });
    await releaseSwipe();

    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 3']);
    expect(await queued(app)).toEqual([
      { storyId: 2, field: 'dismissed', value: true },
      { storyId: 2, field: 'read', value: true },
    ]);
  });
});

describe('Each action says what it did, with « Annuler »', () => {
  test('A dismissal is undone', async () => {
    const [first, second, third] = stories(3);
    await showEdition({
      general: [first!, { ...second!, articles: [accepts('Octet'), refuses('La Dune')] }, third!],
    });

    await swipe('Actualité 2', 'left');
    expect(message()).toBe('Écartée. Les prochaines éditions en tiendront compte.');
    await pressUndo();

    expect(storyTitles()).toEqual(['Actualité 1', 'Actualité 2', 'Actualité 3']);
    expect(hasDot('Actualité 2')).toBe(true);
    expect(today().queryByText(/écartée/)).toBeNull();
  });

  test('A dismissal that cannot weigh says less', async () => {
    const step = aStory('Port de Lorme : un accord', {
      articles: [accepts('Octet')],
      follow: { id: '01JFOLLOW00000000000000001', since: '2026-12-14', previous: null },
    });
    await showEdition({
      followed: [step],
      general: [aStory('Corval', { articles: [refuses('Octet'), refuses('La Dune')] })],
    });

    await swipe('Port de Lorme : un accord', 'left');
    expect(message()).toBe('Écartée.');
    await swipe('Corval', 'left');
    expect(message()).toBe('Écartée.');
  });

  test('a dismissal of an event followed from its line says less', async () => {
    const follow = aFollow({
      origin: { date: DAY, made_at: `${DAY}T04:10:00Z`, section: 'general', position: 1 },
    });
    await showFollowing(new FollowServer({ follows: [follow] }));

    await swipe('Lorme', 'left');

    expect(message()).toBe('Écartée.');
  });

  test('A keeping without network says so', async () => {
    const events = [
      arvenel([accepts('La Dune')]),
      { ...arvenel([refuses('Le Cap')]), title: 'Corval' },
    ];
    await showNews(new NewsServer({ down: true }), events, {
      gestures: { right: 'keep', left: 'dismiss' },
    });

    await swipe('Arvenel', 'right');
    expect(message()).toBe('Gardée : La Dune, avec sa fiche. Partira au retour du réseau.');
    expect(toastUndo()).not.toBeNull();

    await swipe('Corval', 'right');
    expect(message()).toBe('Gardée : Le Cap, sans fiche. Partira au retour du réseau.');
    expect(toastUndo()).not.toBeNull();
  });

  test('A follow is undone by stopping it', async () => {
    await showFollowing(new FollowServer(), { gestures: { right: 'follow', left: 'dismiss' } });

    await swipe('Corval', 'right');
    expect(message()).toBe('Suivie.');
    await pressUndo();
    await settle();

    expect(actionsOf(story('Corval'))).toContain('Suivre');
  });

  test('Keeping is undone from the message, even while it is being sent', async () => {
    const server = new NewsServer();
    const app = await showNews(server, [arvenel([accepts('Octet')])], {
      gestures: { right: 'keep', left: 'dismiss' },
    });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await swipe('Arvenel', 'right');
    expect(message()).toBe('Gardée : Octet, fiche la nuit prochaine.');

    // The capture is on its way: nothing is said, the undo waits for its item.
    await pressUndo();
    expect(toastText()).toBeNull();
    expect(deletions(app)).toEqual([]);
    const item = aKeptItem();
    server.items.push(item);
    held.release(writeAnswers.created(item));
    await settle();
    await settle();
    await settle();

    expect(deletions(app)).toEqual([`/api/items/${item.id}`]);
    expect(toastText()).toBeNull();
    expect(story('Arvenel').props.accessibilityLabel).not.toMatch(/gardée/);
  });

  test('« Ne plus garder » is undone by keeping again', async () => {
    const app = await showNews(
      new NewsServer({ items: [aKeptItem()] }),
      [arvenel([accepts('Octet')])],
      {
        gestures: { right: 'keep', left: 'dismiss' },
      },
    );

    await swipe('Arvenel', 'right');
    await settle();
    expect(message()).toBe('Plus gardée.');
    expect(deletions(app)).toHaveLength(1);
    await pressUndo();
    await settle();
    await settle();

    expect(captured(app).map(({ body }) => (body as { url: string }).url)).toEqual([OCTET]);
    expect(story('Arvenel').props.accessibilityLabel).toMatch(/, gardée/);
  });

  test.each([
    ['a dismissal', 'left'],
    ['a mark read', 'right'],
  ] as const)('« Annuler » of %s that the iPhone cannot keep says so', async (_case, side) => {
    const queue = { broken: false };
    await showEdition({ general: stories(2) }, { openQueue: async (db) => brokenWhen(db, queue) });
    await swipe('Actualité 1', side);
    expect(toastText()).not.toBeNull();

    queue.broken = true;
    await pressUndo();
    await settle();

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
  });

  test('« Annuler » of « Ne plus garder » that the iPhone cannot keep says so', async () => {
    const queue = { broken: false };
    await showNews(new NewsServer({ items: [aKeptItem()] }), [arvenel([accepts('Octet')])], {
      gestures: { right: 'keep', left: 'dismiss' },
      openQueue: async (db) => brokenWhen(db, queue),
    });
    await swipe('Arvenel', 'right');
    await settle();
    expect(message()).toBe('Plus gardée.');

    queue.broken = true;
    await pressUndo();
    await settle();

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
  });

  test('The message goes away', async () => {
    await showEdition({ general: stories(1) });
    await swipe('Actualité 1', 'right');
    expect(message()).toBe('Lue.');

    await settle(5_000);

    expect(toastText()).toBeNull();
    expect(hasDot('Actualité 1')).toBe(false);
  });
});

describe('An impossible action does nothing and says why', () => {
  test('An event of media that refuse the AI is not followed', async () => {
    const app = await showFollowing(
      new FollowServer({
        editions: [
          anEdition(DAY, {
            general: [anEvent('Lorme'), aStory('Corval', { articles: [refuses('Le Cap')] })],
          }),
        ],
      }),
      { gestures: { right: 'follow', left: 'dismiss' } },
    );

    await swipe('Corval', 'right');

    expect(message()).toBe("Pas de suivi possible : ses médias refusent l'IA.");
    expect(await app.follows.all()).toEqual([]);
    expect(toastUndo()).toBeNull();
  });

  test('A page already in the library is not kept again', async () => {
    const app = await showNews(
      new NewsServer({ items: [anItem({ url: OCTET, source: 'share' })] }),
      [arvenel([accepts('Octet')])],
      { gestures: { right: 'keep', left: 'dismiss' } },
    );

    await swipe('Arvenel', 'right');

    expect(message()).toBe('Déjà dans ta bibliothèque.');
    expect(await app.engine.capturesToSend()).toEqual([]);
  });

  test('An item with its fiche is not removed by a swipe', async () => {
    const app = await showNews(
      new NewsServer({
        items: [aKeptItem({ status: 'analyzed', fiche: genericFiche('Le budget est voté.') })],
      }),
      [arvenel([accepts('Octet')])],
      { gestures: { right: 'keep', left: 'dismiss' } },
    );

    await swipe('Arvenel', 'right');

    expect(message()).toBe("Rien à annuler ici : supprime l'élément depuis sa fiche.");
    expect(toastUndo()).toBeNull();
    expect(deletions(app)).toEqual([]);
  });

  test('Ten follows leave no room for a swipe', async () => {
    const follows = Array.from({ length: 10 }, () => aFollow());
    const app = await showFollowing(new FollowServer({ follows }), {
      gestures: { right: 'follow', left: 'dismiss' },
    });

    await swipe('Corval', 'right');

    expect(message()).toBe('Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci.');
    expect(toastUndo()).toBeNull();
    expect(await app.follows.all()).toEqual([]);
    expect(await app.marks.all()).toEqual([]);
  });
});

describe('A swipe that crosses the third gives a haptic tick', () => {
  const ticks = () => jest.mocked(Haptics.impactAsync).mock.calls;

  beforeEach(() => {
    jest.spyOn(Haptics, 'impactAsync').mockResolvedValue(undefined);
  });

  test('one light tick each time the third is crossed, either way', async () => {
    await showEdition({ general: stories(2) });

    await startSwipe(story('Actualité 1'), 'right', 0.2);
    await moveSwipe('right', 0.3);
    expect(ticks()).toEqual([]);
    await moveSwipe('right', 0.4);
    expect(ticks()).toEqual([[Haptics.ImpactFeedbackStyle.Light]]);
    await moveSwipe('right', 0.6);
    expect(ticks()).toHaveLength(1);
    await moveSwipe('right', 0.2);
    expect(ticks()).toHaveLength(2);
    await releaseSwipe();

    expect(ticks()).toHaveLength(2);
    expect(hasDot('Actualité 1')).toBe(true);
  });

  test('a short swipe gives none', async () => {
    await showEdition({ general: stories(2) });

    await swipe('Actualité 1', 'right', 0.25);

    expect(ticks()).toEqual([]);
  });

  test('a side set to none gives none', async () => {
    await showEdition({ general: stories(2) }, { gestures: { right: 'read', left: 'none' } });

    // Refused from the start: the line is not taken.
    await swipe('Actualité 1', 'left', 0.6);
    expect(ticks()).toEqual([]);

    // Taken to the right, then brought to the side that does nothing, which does not move: a
    // release would no longer act.
    await startSwipe(story('Actualité 1'), 'right', 0.4);
    await moveSwipe('left', 0.4);
    expect(ticks()).toHaveLength(2);
    await releaseSwipe();
    expect(ticks()).toHaveLength(2);
    expect(hasDot('Actualité 1')).toBe(true);
  });

  test('the next swipe starts without the tick of the last one', async () => {
    await showEdition({ general: stories(3) });

    await swipe('Actualité 1', 'right', 0.5);
    await swipe('Actualité 2', 'right', 0.5);

    expect(ticks()).toHaveLength(2);
  });
});

describe('The swipe stops the scroll of the screen while it holds the touch', () => {
  const scrolls = () => today().getByTestId('today-screen').props.scrollEnabled;

  test('the scroll stops while the line is swiped, and comes back at the release', async () => {
    await showEdition({ general: stories(2) });
    expect(scrolls()).toBe(true);

    await startSwipe(story('Actualité 1'), 'right', 0.2);
    expect(scrolls()).toBe(false);
    await releaseSwipe();

    expect(scrolls()).toBe(true);
  });

  test('a touch iOS takes away gives the scroll back', async () => {
    await showEdition({ general: stories(2) });

    await startSwipe(story('Actualité 1'), 'right', 0.5);
    await interruptSwipe();

    expect(scrolls()).toBe(true);
    expect(hasDot('Actualité 1')).toBe(true);
  });

  test('a line that leaves the screen during its swipe gives the scroll back', async () => {
    await showEdition({ general: stories(2) });

    await startSwipe(story('Actualité 1'), 'right', 0.2);
    expect(scrolls()).toBe(false);
    await press(today().getByRole('button', { name: "J'ai terminé" }));
    await settle();

    expect(storyTitles()).toEqual([]);
    expect(scrolls()).toBe(true);
  });
});

describe('A long press gives every action', () => {
  test('The menu dismisses an event when no side does', async () => {
    await showEdition({ general: stories(2) }, { gestures: { right: 'none', left: 'none' } });

    await chooseInMenu('Actualité 1,', 'Pas pour moi');
    await settle();

    expect(storyTitles()).toEqual(['Actualité 2']);
    expect(message()).toBe('Écartée.');
    expect(toastUndo()).not.toBeNull();
  });

  test('The menu names the current state', async () => {
    const follow = aFollow({
      origin: { date: DAY, made_at: `${DAY}T04:10:00Z`, section: 'general', position: 2 },
    });
    await showFollowing(new FollowServer({ follows: [follow] }));
    await swipe('Corval', 'right');

    expect(menuTitlesLabelled('Corval,')).toEqual([
      'Ouvrir',
      'Marquer non lue',
      'Garder',
      'Ne plus suivre',
      'Pas pour moi',
    ]);
  });

  test('« Ouvrir » opens the event', async () => {
    const app = await showEdition({ general: stories(2) });

    await chooseInMenu('Actualité 2,', 'Ouvrir');

    expect(app.pathname()).toBe(`/editions/${DAY}/2`);
    expect(top().getByRole('header', { name: 'Actualité 2' })).toBeVisible();
  });
});

describe('VoiceOver reaches every action without a swipe', () => {
  test('A line offers its actions to VoiceOver', async () => {
    await showFollowing(new FollowServer());
    const line = () => story('Corval');

    expect(line().props.role).toBe('button');
    expect(actionsOf(line())).toEqual(['Marquer lue', 'Garder', 'Suivre', 'Pas pour moi']);
    await chooseAction(line(), 'Marquer lue');
    await settle();

    expect(hasDot('Corval')).toBe(false);
    expect(actionsOf(line())[0]).toBe('Marquer non lue');
  });
});

describe('The setting of the edition swipes the lines of an edition only', () => {
  test('A previous morning is swiped too', async () => {
    const app = await showEdition([
      anEdition(DAY),
      anEdition('2026-12-15', { general: stories(2) }),
    ]);
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));

    await startSwipe(top().getByRole('button', { name: /^Actualité 1,/ }), 'left', 0.5);
    await releaseSwipe();

    expect(top().queryByRole('button', { name: /^Actualité 1,/ })).toBeNull();
    expect((await app.marks.all()).map(({ date, field }) => [date, field])).toEqual([
      ['2026-12-15', 'dismissed'],
      ['2026-12-15', 'read'],
    ]);
  });

  test('An older server offers no mark', async () => {
    const app = await showEdition({
      // As a server older than the marks answers them.
      general: stories(2).map(({ id: _id, ...event }) => event) as EditionStory[],
      story_states: [],
    });

    for (const titles of [menuTitlesLabelled('Actualité 1,'), actionsOf(story('Actualité 1'))]) {
      expect(titles).not.toContain('Marquer lue');
      expect(titles).not.toContain('Pas pour moi');
    }
    expect(menuTitlesLabelled('Actualité 1,')?.[0]).toBe('Ouvrir');
    await chooseInMenu('Actualité 1,', 'Ouvrir');

    expect(app.pathname()).toBe(`/editions/${DAY}/@0`);
    expect(top().getByRole('header', { name: 'Actualité 1' })).toBeVisible();
  });

  test('À lire does not use the setting of the edition', async () => {
    const card = (title: string) =>
      today().getByRole('button', { name: new RegExp(`^${title}, `) });
    const pinned = (title: string) =>
      within(card(title)).queryByLabelText('Épinglé', { includeHiddenElements: true }) !== null;
    const fiche = genericFiche('Le budget est voté.');
    const app = await showEdition(
      { general: stories(1) },
      {
        // The copy holds the setting of the edition, and none of « À lire »: the server answers
        // none (`404`, its defaults).
        gestures: { right: 'dismiss', left: 'none' },
        content: {
          items: [
            anItem({ title: 'Élément 1', created_at: '2026-11-20T09:00:00Z', fiche }),
            anItem({ title: 'Élément 2', created_at: '2026-11-19T09:00:00Z', fiche }),
          ],
        },
      },
    );

    await startSwipe(card('Élément 1'), 'right', 0.5);
    expect(underSwipe()?.word).toBe('Lu');
    await releaseSwipe();
    expect(today().queryByRole('button', { name: /^Élément 1, / })).toBeNull();
    await startSwipe(card('Élément 2'), 'left', 0.5);
    expect(underSwipe()?.word).toBe('Épingler');
    await releaseSwipe();

    expect(pinned('Élément 2')).toBe(true);
    expect((await app.queue.pending()).map(({ kind, body }) => ({ kind, body }))).toEqual([
      { kind: 'reading', body: { read_status: 'read' } },
      { kind: 'pin', body: { is_pinned: true } },
    ]);
    expect(await app.marks.all()).toEqual([]);
  });
});
