// The gestures on the followed events in the queue (offline-writes, news-follow design D13): the
// copy and the queue on node:sqlite, the gestures received by FakeWrites, the followed events
// answered by `h.server.follows`. Every title is fictitious.
import type { components } from '@/api/schema.gen';
import {
  aFollow,
  anEdition,
  anItem,
  followHeadOf,
  lastPage,
  type Follow,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  tearDown,
  tempFolder,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { createQueueVersion4 } from '@/features/offline/__fixtures__/olderQueue';
import { followOfEvent, heldFollows, type ShownFollow } from '@/features/offline/follows';
import { CaptureQueue } from '@/features/offline/queue/CaptureQueue';
import { ShoppingQueue } from '@/features/offline/queue/ShoppingQueue';
import { WriteQueue } from '@/features/offline/queue/WriteQueue';
import type { Refusal } from '@/features/offline/replay';
import { refusalAlert } from '@/features/offline/ReplayRefusals';
import { copyFingerprint } from '@/features/offline/schema';
import { writeAnswers, type SeenWrite, type WriteAnswer } from '@/testing/fakeWrites';

afterEach(tearDown);

type NewFollow = components['schemas']['NewFollow'];

const DAY = '2026-12-16';
const EDITION = anEdition(DAY);
const EVENT = { date: DAY, madeAt: EDITION.made_at, section: 'general', position: 1 } as const;
const LIMIT = 'urn:hippo:problem:news-limit';

/** What the server answers a creation: the event followed under the identifier sent. */
const headFor = ({ id, date, made_at, section, position }: NewFollow) =>
  followHeadOf(aFollow({ id, origin: { date, made_at, section, position } }));

/** Answers every gesture as the server accepts it, and every other write with `{}`. */
function accepting(seen: SeenWrite): WriteAnswer {
  if (seen.method === 'POST' && seen.path === '/api/follows') {
    return writeAnswers.created(headFor(seen.body as NewFollow));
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

/** The copy of the morning, its edition held (and `follows`), then the writes without network. */
async function offline(...follows: Follow[]): Promise<Harness> {
  const h = await opened();
  h.server.follows.kept = follows;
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

/** The followed event of the first general event of the edition, as the screens are shown it. */
const followed = async (h: Harness): Promise<ShownFollow | null> =>
  followOfEvent(await h.engine.follows(), EDITION, EVENT);
const received = (h: Harness) => h.writes.requests.map(({ method, path }) => `${method} ${path}`);
const refusalsOf = (h: Harness) => {
  const seen: Refusal[][] = [];
  h.engine.onRefusals((refusals) => seen.push(refusals));
  return seen;
};
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('The gestures on the followed events are queued and shown at once', () => {
  test('A gesture made without network is sent later', async () => {
    const first = await offline();
    const shown: Promise<ShownFollow | null>[] = [];
    first.engine.onApplied(() => shown.push(followed(first)));
    const id = await first.engine.follow(EVENT);
    await first.engine.idle();
    expect(received(first)).toEqual([]);
    await closeApp(first);

    const h = await opened(first.folder);
    h.engine.onApplied(() => shown.push(followed(h)));
    expect((await followed(h))?.sent).toBe(false);
    h.server.follows.kept = [aFollow({ id })];
    await syncAll(h);

    expect(received(h)).toEqual(['POST /api/follows']);
    expect(h.writes.requests[0]?.body).toEqual({ id, ...body() });
    expect((await Promise.all(shown)).map((follow) => follow?.id)).not.toContain(undefined);
    expect(await followed(h)).toMatchObject({ id, sent: true, held: true });
    expect(await h.follows.all()).toEqual([]);
  });

  test('A refresh does not undo a gesture just made', async () => {
    const follow = aFollow({ id: '01JFOLLOW00000000000000001' });
    const h = await opened();
    h.server.follows.kept = [follow];
    await syncAll(h);
    const page = h.server.hold();
    h.server.answer(page.answer);
    const syncing = h.engine.sync();
    await h.server.receivedRequests(2);
    const shown: Promise<string | null | undefined>[] = [];
    h.engine.onApplied(() => shown.push(followed(h).then((f) => f?.stoppedAt)));

    await h.engine.changeFollow(follow.id, true);
    const [stop, list] = [h.writes.hold(), h.server.hold()];
    h.writes.answer(stop.answer);
    h.server.follows.answer('list', list.answer);
    page.release(answers.page(lastPage({}, 'T2')));
    await syncing;
    await h.writes.receivedRequests(1);
    await h.server.follows.receivedRequests(3);
    list.release(answers.json({ follows: [followHeadOf(follow)] }));
    await pause();
    expect((await followed(h))?.stoppedAt).not.toBeNull();

    const stopped = { ...follow, stopped_at: '2026-12-16T06:05:00Z', stopped_by: 'user' as const };
    h.server.follows.kept = [stopped];
    stop.release(writeAnswers.ok(followHeadOf(stopped)));
    await h.engine.idle();

    expect(received(h)).toEqual([`PATCH /api/follows/${follow.id}`]);
    expect(h.writes.requests[0]?.body).toEqual({ stopped: true });
    expect((await followed(h))?.stoppedAt).toBe('2026-12-16T06:05:00Z');
    expect(await Promise.all(shown)).not.toContain(null);
    expect(await h.follows.all()).toEqual([]);
  });

  test('A gesture cut between the queue and the copy is shown at the next opening', async () => {
    const first = await offline();
    // The queue alone, as an app killed before the screens were told.
    await first.follows.follow({ id: '01JFOLLOW00000000000000003', ...body() }, 1);
    await closeApp(first);

    const h = await opened(first.folder);
    h.writes.networkOff = true;
    h.server.fallback = () => answers.noAnswer();

    expect(await followed(h)).toMatchObject({ id: '01JFOLLOW00000000000000003', sent: false });
    expect((await followed(h))?.thread.map(({ title }) => title)).toEqual([
      EDITION.general[0]?.title,
    ]);
  });

  test('The gestures go after the finishes and before the captures', async () => {
    const h = await offline();

    await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
    await h.engine.follow(EVENT);
    await h.engine.finishEdition(DAY);
    await backOnline(h);

    expect(received(h)).toEqual([
      `PUT /api/editions/${DAY}/read`,
      'POST /api/follows',
      'POST /api/items',
    ]);
  });
});

describe('A gesture the server refuses is dropped and said once', () => {
  test('A follow refused at the replay is said once', async () => {
    const h = await offline();
    const said = refusalsOf(h);
    await h.engine.follow(EVENT);
    h.writes.answer(writeAnswers.problem(409, LIMIT));

    await backOnline(h);
    h.engine.requestReplay();
    await h.engine.idle();

    expect(said).toEqual([[{ kind: 'follow', problemType: LIMIT }]]);
    expect(await followed(h)).toBeNull();
    expect(await h.follows.all()).toEqual([]);
  });

  test('A creation refused for its form is said once', async () => {
    const h = await offline();
    const said = refusalsOf(h);
    await h.engine.follow(EVENT);
    h.writes.answer(writeAnswers.problem(400));

    await backOnline(h);
    h.engine.requestReplay();
    await h.engine.idle();

    expect(said).toEqual([[{ kind: 'follow', problemType: 'about:blank' }]]);
    expect(refusalAlert(said[0] ?? []).message).toBe("Une nouvelle n'a pas été suivie.");
    expect(await followed(h)).toBeNull();
    expect(await h.follows.all()).toEqual([]);
  });

  test('A creation of an edition the server no longer has is said once', async () => {
    const h = await offline();
    const said = refusalsOf(h);
    await h.engine.follow(EVENT);
    h.writes.answer(writeAnswers.problem(404));

    await backOnline(h);

    expect(said).toEqual([[{ kind: 'follow', problemType: 'about:blank', gone: true }]]);
    expect(await followed(h)).toBeNull();
  });

  test('A stop of a follow deleted meanwhile is dropped silently', async () => {
    const follow = aFollow();
    const h = await offline(follow);
    const said = refusalsOf(h);
    await h.engine.changeFollow(follow.id, true);
    await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
    h.writes.answer(writeAnswers.problem(404));

    await backOnline(h);

    expect(await h.follows.all()).toEqual([]);
    expect(said).toEqual([]);
    expect(received(h)).toEqual([`PATCH /api/follows/${follow.id}`, 'POST /api/items']);
  });

  test('a taking up again refused at ten is said once', async () => {
    const follow = aFollow({ stopped_at: '2026-12-15T06:00:00Z', stopped_by: 'quiet' });
    const h = await offline(follow);
    const said = refusalsOf(h);
    await h.engine.changeFollow(follow.id, false);
    h.writes.answer(writeAnswers.problem(409, LIMIT));

    await backOnline(h);

    expect(said).toEqual([[{ kind: 'resume', problemType: LIMIT }]]);
    expect((await followed(h))?.stoppedAt).toBe('2026-12-15T06:00:00Z');
  });

  test('a taking up again refused otherwise is said without the limit', () => {
    expect(refusalAlert([{ kind: 'resume', problemType: 'about:blank' }]).message).toBe(
      "Une nouvelle n'a pas été reprise.",
    );
    expect(refusalAlert([{ kind: 'resume', problemType: LIMIT }]).message).toBe(
      "Une nouvelle n'a pas été reprise\u00a0: tu en suis déjà 10.",
    );
  });

  test('A follow made on both iPhones becomes one', async () => {
    const h = await offline();
    const here = await h.engine.follow(EVENT);
    await h.engine.changeFollow(here, true);
    const other = aFollow();
    h.server.follows.kept = [other];
    h.writes.answer(writeAnswers.ok(followHeadOf(other)));

    await backOnline(h);

    expect(received(h)).toEqual(['POST /api/follows']);
    expect((await heldFollows(h.db)).map(({ head }) => head.id)).toEqual([other.id]);
    expect(await followed(h)).toMatchObject({ id: other.id, stoppedAt: null });
    expect(await h.follows.all()).toEqual([]);
  });

  test('A server that fails keeps the gesture without holding back the captures', async () => {
    const h = await offline();
    await h.engine.follow(EVENT);
    await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
    // At each replay, the one after the capture included.
    h.writes.fallback = (seen) =>
      seen.path === '/api/follows' ? writeAnswers.problem(500) : accepting(seen);

    await backOnline(h);

    expect(received(h)).toEqual(['POST /api/follows', 'POST /api/items', 'POST /api/follows']);
    expect(await h.follows.all()).toHaveLength(1);
    expect(await followed(h)).toMatchObject({ sent: false });
  });

  test('no answer stops the replay, the gesture kept', async () => {
    const h = await offline();
    await h.engine.follow(EVENT);
    await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
    h.writes.answer(writeAnswers.noAnswer());

    await backOnline(h);

    expect(received(h)).toEqual(['POST /api/follows']);
    expect(await h.follows.all()).toHaveLength(1);
  });
});

describe('The queue keeps what waits when it learns the follows', () => {
  test('A queue of the former version keeps its writes', async () => {
    const folder = tempFolder();
    const item = anItem();
    const older = await createQueueVersion4(folder, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));
    await new WriteQueue(older).setPinned(item.id, true, 1);
    await new ShoppingQueue(older).add(
      [{ id: item.id, add_line: { id: item.id, name: 'café' } }],
      1,
    );
    const captures = new CaptureQueue(older);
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
    await h.engine.follow(EVENT);
    h.writes.fallback = (seen) =>
      seen.path === '/api/shopping-list/changes' ? writeAnswers.ok({ lines: [] }) : accepting(seen);
    await backOnline(h);

    expect(received(h)).toEqual([
      'POST /api/shopping-list/changes',
      `PATCH /api/items/${item.id}`,
      'POST /api/follows',
      'POST /api/items',
    ]);
  });

  test('Another token empties the gestures', async () => {
    const first = await offline();
    await first.engine.follow(EVENT);
    await closeApp(first);

    const h = await opened(first.folder, 'token-b-0123456789abcdef0123456789');
    await h.engine.database();

    expect(await h.follows.all()).toEqual([]);
  });
});

/** The creation of the first general event, without its identifier. */
function body(): Omit<NewFollow, 'id'> {
  return { date: DAY, made_at: EDITION.made_at, section: 'general', position: 1 };
}
