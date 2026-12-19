// The marks of the events of the editions in the queue (offline-writes, edition-redesign design D4,
// D5): the copy and the queue on node:sqlite, the marks received by FakeWrites, the editions
// answered by `h.server.editions`. Every title is fictitious.
import type { components } from '@/api/schema.gen';
import {
  aFollow,
  anEdition,
  anEditionStory,
  anItem,
  followHeadOf,
  headOf,
  lastPage,
  type Edition,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  tearDown,
  tempFolder,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { createQueueVersion5 } from '@/features/offline/__fixtures__/olderQueue';
import { markedStory } from '@/features/offline/storyStates';
import { CaptureQueue } from '@/features/offline/queue/CaptureQueue';
import { EditionReads } from '@/features/offline/queue/EditionReads';
import { FollowWrites } from '@/features/offline/queue/FollowWrites';
import type { MarkedStory } from '@/features/offline/queue/StoryMarks';
import { WriteQueue } from '@/features/offline/queue/WriteQueue';
import type { Refusal } from '@/features/offline/replay';
import { copyFingerprint } from '@/features/offline/schema';
import type { StoryState } from '@/features/offline/storyStates';
import { writeAnswers, type SeenWrite, type WriteAnswer } from '@/testing/fakeWrites';

afterEach(tearDown);

type NewFollow = components['schemas']['NewFollow'];

const DAY = '2026-12-16';
const EDITION = anEdition(DAY, {
  general: [
    anEditionStory({ id: 11, title: 'Arvenel : le budget adopté' }),
    anEditionStory({ id: 12, title: 'Lorme : le pont rouvert' }),
  ],
});
const FIRST: MarkedStory = { date: DAY, madeAt: EDITION.made_at, storyId: 11 };
const SECOND: MarkedStory = { ...FIRST, storyId: 12 };
const MARK_PATH = `/api/editions/${DAY}/stories/11`;
const EVENT = { date: DAY, madeAt: EDITION.made_at, section: 'general', position: 1 } as const;

/** The edition as the server tells it, its events in these states, finished or not. */
function told(states: Record<number, Partial<StoryState>>, readAt: string | null = null): Edition {
  return {
    ...EDITION,
    read_at: readAt,
    story_states: EDITION.story_states.map((state) => ({ ...state, ...states[state.id] })),
  };
}

/** Answers every write as the server accepts it. */
function accepting(seen: SeenWrite): WriteAnswer {
  if (seen.method === 'POST' && seen.path === '/api/follows') {
    const { id, date, made_at, section, position } = seen.body as NewFollow;
    return writeAnswers.created(
      followHeadOf(aFollow({ id, origin: { date, made_at, section, position } })),
    );
  }
  return writeAnswers.ok({});
}

async function opened(folder?: string, token?: string): Promise<Harness> {
  const h = await setUp(folder, token);
  h.clock.ms = Date.parse('2026-12-16T07:00:00+01:00');
  h.server.editions.kept = [EDITION];
  h.server.follows.kept = [];
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  h.writes.fallback = accepting;
  return h;
}

/** The copy of the morning, its edition held, then the marks without network. */
async function offline(): Promise<Harness> {
  const h = await opened();
  await syncAll(h);
  h.writes.networkOff = true;
  return h;
}

async function syncAll(h: Harness): Promise<void> {
  await h.engine.sync();
  await h.engine.idle();
}

/** The network is back: what waited is sent, then a sync follows. */
async function backOnline(h: Harness): Promise<void> {
  await h.engine.idle();
  h.writes.networkOff = false;
  h.engine.requestReplay();
  await h.engine.idle();
}

/** The state of an event as the screens show it. */
const shown = async (h: Harness, story: MarkedStory = FIRST): Promise<StoryState | undefined> =>
  (await h.engine.shownEdition(DAY))?.states[story.storyId];
/** The state of an event at each change told to the screens from now on. */
function shownAtEachChange(h: Harness): Promise<StoryState | undefined>[] {
  const seen: Promise<StoryState | undefined>[] = [];
  h.engine.onApplied(() => seen.push(shown(h)));
  return seen;
}
const received = (h: Harness) => h.writes.requests.map(({ method, path }) => `${method} ${path}`);
const refusalsOf = (h: Harness) => {
  const seen: Refusal[][] = [];
  h.engine.onRefusals((refusals) => seen.push(refusals));
  return seen;
};
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

const dismiss = (h: Harness, story: MarkedStory = FIRST) =>
  h.engine.markStory(story, { dismissed: true, read: true });
const setRead = (h: Harness, read: boolean, story: MarkedStory = FIRST) =>
  h.engine.markStory(story, { read });
const capture = (h: Harness) => h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });

describe('The marks of an event are queued and shown at once', () => {
  test('A dismissal without network is sent later', async () => {
    const first = await offline();
    await dismiss(first);
    expect(await shown(first)).toEqual({ read: true, dismissed: true });
    await first.engine.idle();
    expect(received(first)).toEqual([]);
    await closeApp(first);

    const h = await opened(first.folder);
    const seen = shownAtEachChange(h);
    expect(await shown(h)).toEqual({ read: true, dismissed: true });
    h.server.editions.kept = [told({ 11: { read: true, dismissed: true } })];
    await syncAll(h);

    expect(received(h)).toEqual([`PATCH ${MARK_PATH}`]);
    expect(h.writes.requests[0]?.body).toEqual({
      made_at: EDITION.made_at,
      dismissed: true,
      read: true,
    });
    expect(seen.length).toBeGreaterThan(0);
    expect(await Promise.all(seen)).toEqual(seen.map(() => ({ read: true, dismissed: true })));
    expect(await shown(h)).toEqual({ read: true, dismissed: true });
    expect(await h.marks.all()).toEqual([]);
  });

  test('an unread mark after a dismissal does not break the dismissal', async () => {
    const h = await offline();

    await dismiss(h);
    await setRead(h, false);
    await backOnline(h);

    expect(received(h)).toEqual([`PATCH ${MARK_PATH}`]);
    // The server refuses a dismissed event left unread (RG-133): the dismissal wins.
    expect(h.writes.requests[0]?.body).toEqual({
      made_at: EDITION.made_at,
      dismissed: true,
      read: true,
    });
    expect(await h.marks.all()).toEqual([]);
  });

  test('For one field the last mark wins', async () => {
    const h = await offline();

    await setRead(h, true);
    await setRead(h, false);
    await setRead(h, true);
    await backOnline(h);

    expect(received(h)).toEqual([`PATCH ${MARK_PATH}`]);
    expect(h.writes.requests[0]?.body).toEqual({ made_at: EDITION.made_at, read: true });
  });

  test('A refresh does not undo a mark just made', async () => {
    const h = await opened();
    await syncAll(h);
    const page = h.server.hold();
    h.server.answer(page.answer);
    const syncing = h.engine.sync();
    await h.server.receivedRequests(2);
    const seen = shownAtEachChange(h);

    await dismiss(h);
    const [mark, list] = [h.writes.hold(), h.server.hold()];
    h.writes.answer(mark.answer);
    h.server.editions.answer('list', list.answer);
    page.release(answers.page(lastPage({}, 'T2')));
    await syncing;
    await h.writes.receivedRequests(1);
    await h.server.editions.receivedRequests(3);
    list.release(answers.json({ editions: [headOf(EDITION)] }));
    await pause();
    expect(await shown(h)).toEqual({ read: true, dismissed: true });

    h.server.editions.kept = [told({ 11: { read: true, dismissed: true } })];
    mark.release(writeAnswers.ok({ id: 11, read: true, dismissed: true }));
    await h.engine.idle();

    expect(received(h)).toEqual([`PATCH ${MARK_PATH}`]);
    expect(await Promise.all(seen)).toEqual(seen.map(() => ({ read: true, dismissed: true })));
    expect(await shown(h)).toEqual({ read: true, dismissed: true });
    expect(await h.marks.all()).toEqual([]);
  });

  test('A mark cut between the queue and the copy is shown at the next opening', async () => {
    const first = await offline();
    // The queue alone, as an app killed before the screens were told.
    await first.marks.mark(FIRST, { dismissed: true, read: true }, 1);
    await closeApp(first);

    const h = await opened(first.folder);
    h.writes.networkOff = true;
    h.server.fallback = () => answers.noAnswer();

    expect(await shown(h)).toEqual({ read: true, dismissed: true });
  });

  test('a mark written again during its request waits for the next replay', async () => {
    const h = await offline();
    await setRead(h, true);
    const held = h.writes.hold();
    h.writes.answer(held.answer);
    h.writes.networkOff = false;
    h.engine.requestReplay();
    await h.writes.receivedRequests(1);

    await setRead(h, false);
    held.release(writeAnswers.ok({ id: 11, read: true, dismissed: false }));
    await h.engine.idle();

    expect(received(h)).toEqual([`PATCH ${MARK_PATH}`, `PATCH ${MARK_PATH}`]);
    expect(h.writes.requests[1]?.body).toEqual({ made_at: EDITION.made_at, read: false });
  });

  test('an event without identifier is neither marked nor sent', async () => {
    const h = await offline();
    const { general } = EDITION;
    const withoutIds = {
      ...EDITION,
      made_at: '2026-12-16T05:10:00Z',
      general: general.map(({ id: _, ...story }) => story),
      story_states: [],
    };
    // An edition of a server older than the marks: its events have no `id`, which the contract's
    // type requires.
    h.server.editions.kept = [withoutIds as unknown as Edition];
    await syncAll(h);
    const shownEdition = await h.engine.shownEdition(DAY);
    const [story] = shownEdition?.edition.general ?? [];
    await backOnline(h);

    expect(shownEdition?.states).toEqual({});
    expect(story).toBeDefined();
    expect(markedStory(withoutIds, story ?? {})).toBeNull();
    expect(received(h)).toEqual([]);
  });
});

describe('The marks go after the finishes, and a finish reads what was unread before it', () => {
  test('A mark made after the finish goes after it', async () => {
    const h = await offline();

    await h.engine.finishEdition(DAY);
    await setRead(h, false);
    expect(await shown(h)).toEqual({ read: false, dismissed: false });
    expect(await shown(h, SECOND)).toEqual({ read: true, dismissed: false });
    h.server.editions.kept = [
      told({ 11: { read: false }, 12: { read: true } }, '2026-12-16T06:30:00Z'),
    ];
    await backOnline(h);

    expect(received(h)).toEqual([`PUT /api/editions/${DAY}/read`, `PATCH ${MARK_PATH}`]);
    expect(h.writes.requests[1]?.body).toEqual({ made_at: EDITION.made_at, read: false });
    expect(await shown(h)).toEqual({ read: false, dismissed: false });
  });

  test('the marks of an edition whose finish failed wait for it', async () => {
    const h = await offline();
    await h.engine.finishEdition(DAY);
    await setRead(h, false);
    h.writes.answer(writeAnswers.problem(500));

    await backOnline(h);
    expect(received(h)).toEqual([`PUT /api/editions/${DAY}/read`]);
    expect(await shown(h)).toEqual({ read: false, dismissed: false });

    h.server.editions.kept = [
      told({ 11: { read: false }, 12: { read: true } }, '2026-12-16T06:30:00Z'),
    ];
    h.engine.requestReplay();
    await h.engine.idle();

    expect(received(h)).toEqual([
      `PUT /api/editions/${DAY}/read`,
      `PUT /api/editions/${DAY}/read`,
      `PATCH ${MARK_PATH}`,
    ]);
    expect(h.writes.requests[2]?.body).toEqual({ made_at: EDITION.made_at, read: false });
    expect(await shown(h)).toEqual({ read: false, dismissed: false });
    expect(await h.marks.all()).toEqual([]);
  });

  test('a finish accepted stays shown until the edition made again arrives', async () => {
    const h = await offline();
    await h.engine.finishEdition(DAY);
    // Every event shown at each change, the first edition's then the one made again.
    const seen: Promise<StoryState[]>[] = [];
    h.engine.onApplied(() =>
      seen.push(h.engine.shownEdition(DAY).then((edition) => Object.values(edition?.states ?? {}))),
    );
    const again = anEdition(DAY, {
      made_at: '2026-12-16T05:40:00Z',
      read_at: '2026-12-16T06:30:00Z',
      general: [anEditionStory({ id: 41, title: 'Arvenel : le budget revu' })],
    });
    h.server.editions.kept = [again];
    const body = h.server.hold();
    h.server.editions.answer(DAY, body.answer);

    h.writes.networkOff = false;
    h.engine.requestReplay();
    await h.server.editions.receivedRequests(4);
    expect(await shown(h)).toEqual({ read: true, dismissed: false });
    expect(await h.editionReads.days()).toEqual(new Set([DAY]));
    body.release(answers.json(again));
    await h.engine.idle();

    const states = (await Promise.all(seen)).flat();
    expect(states.length).toBeGreaterThan(0);
    expect(states.filter(({ read }) => !read)).toEqual([]);
    expect((await h.engine.shownEdition(DAY))?.states).toEqual({
      41: { read: true, dismissed: false },
    });
    expect(await h.editionReads.days()).toEqual(new Set());
  });

  test('a second finish drops no mark', async () => {
    const h = await offline();
    await h.engine.finishEdition(DAY);
    await setRead(h, false);

    await h.engine.finishEdition(DAY);

    expect(await shown(h)).toEqual({ read: false, dismissed: false });
    expect(await h.marks.all()).toHaveLength(1);
  });

  test('An unread mark made before the finish is dropped', async () => {
    const h = await offline();

    await setRead(h, false);
    await h.engine.finishEdition(DAY);
    expect(await h.marks.all()).toEqual([]);
    expect(await shown(h)).toEqual({ read: true, dismissed: false });
    h.server.editions.kept = [
      told({ 11: { read: true }, 12: { read: true } }, '2026-12-16T06:30:00Z'),
    ];
    await backOnline(h);

    expect(received(h)).toEqual([`PUT /api/editions/${DAY}/read`]);
    expect(await shown(h)).toEqual({ read: true, dismissed: false });
  });

  test('The marks go before the follows and the captures', async () => {
    const h = await offline();

    await capture(h);
    await h.engine.follow(EVENT);
    await dismiss(h);
    await h.engine.finishEdition(DAY);
    await backOnline(h);

    expect(received(h)).toEqual([
      `PUT /api/editions/${DAY}/read`,
      `PATCH ${MARK_PATH}`,
      'POST /api/follows',
      'POST /api/items',
    ]);
  });

  test('the marks of several events go one request each, in the order made', async () => {
    const h = await offline();

    await setRead(h, true, SECOND);
    h.clock.ms += 1;
    await dismiss(h);
    h.clock.ms += 1;
    await h.engine.markStory(SECOND, { dismissed: false });
    await backOnline(h);

    expect(received(h)).toEqual([`PATCH /api/editions/${DAY}/stories/12`, `PATCH ${MARK_PATH}`]);
    expect(h.writes.requests[0]?.body).toEqual({
      made_at: EDITION.made_at,
      read: true,
      dismissed: false,
    });
  });
});

describe('A mark the server refuses is dropped silently', () => {
  test('A mark for an edition deleted meanwhile is dropped', async () => {
    const h = await offline();
    const said = refusalsOf(h);
    await dismiss(h);
    await capture(h);
    h.server.editions.kept = [];
    h.writes.answer(writeAnswers.problem(404));

    await backOnline(h);

    expect(await h.marks.all()).toEqual([]);
    expect(said).toEqual([]);
    expect(received(h)).toEqual([`PATCH ${MARK_PATH}`, 'POST /api/items']);
  });

  test('A server that fails keeps the mark without holding back the captures', async () => {
    const h = await offline();
    await dismiss(h);
    await capture(h);
    // At each replay, the one after the capture included.
    h.writes.fallback = (seen) =>
      seen.path === MARK_PATH ? writeAnswers.problem(500) : accepting(seen);

    await backOnline(h);

    expect(received(h)).toEqual([`PATCH ${MARK_PATH}`, 'POST /api/items', `PATCH ${MARK_PATH}`]);
    expect((await h.marks.all()).map(({ acceptedMs }) => acceptedMs)).toEqual([null, null]);
    expect(await shown(h)).toEqual({ read: true, dismissed: true });
  });

  test('a mark refused for its form is dropped without a word', async () => {
    const h = await offline();
    const said = refusalsOf(h);
    await dismiss(h);
    h.writes.answer(writeAnswers.problem(400));

    await backOnline(h);

    expect(said).toEqual([]);
    expect(await h.marks.all()).toEqual([]);
    expect(await shown(h)).toEqual({ read: false, dismissed: false });
  });

  test('no answer stops the replay, the mark kept', async () => {
    const h = await offline();
    await dismiss(h);
    await capture(h);
    h.writes.answer(writeAnswers.noAnswer());

    await backOnline(h);

    expect(received(h)).toEqual([`PATCH ${MARK_PATH}`]);
    expect(await h.marks.all()).toHaveLength(2);
  });
});

describe('The queue keeps what waits when it learns the marks', () => {
  test('A queue of the former version keeps its writes', async () => {
    const folder = tempFolder();
    const item = anItem();
    const older = await createQueueVersion5(folder, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));
    await new WriteQueue(older).setPinned(item.id, true, 1);
    await new EditionReads(older).add(DAY, 1);
    const captures = new CaptureQueue(older);
    const followId = await captures.newId(1);
    await new FollowWrites(older).follow(
      { id: followId, date: DAY, made_at: EDITION.made_at, section: 'general', position: 1 },
      1,
    );
    const clientId = await captures.newId(1);
    await captures.add(
      {
        clientId,
        kind: 'note',
        body: { note: 'Idée', is_private: false, client_id: clientId, source: 'manual' },
      },
      { capturedMs: 1, knownMs: null },
    );
    await older.close();

    const h = await opened(folder);
    h.writes.networkOff = true;
    await syncAll(h);
    await dismiss(h);
    await backOnline(h);

    expect(received(h)).toEqual([
      `PATCH /api/items/${item.id}`,
      `PUT /api/editions/${DAY}/read`,
      `PATCH ${MARK_PATH}`,
      'POST /api/follows',
      'POST /api/items',
    ]);
  });

  test('Another token empties the marks', async () => {
    const first = await offline();
    await dismiss(first);
    await closeApp(first);

    const h = await opened(first.folder, 'token-b-0123456789abcdef0123456789');
    await h.engine.database();

    expect(await h.marks.all()).toEqual([]);
  });
});
