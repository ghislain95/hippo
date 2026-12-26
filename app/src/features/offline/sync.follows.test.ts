// The followed events in the copy (offline-cache, news-follow design D13): the real engine on
// node:sqlite, the followed events answered by `h.server.follows`, apart from the syncs. Every
// title is fictitious.
import {
  aFollow,
  aFollowStep,
  anEdition,
  anItem,
  followHeadOf,
  lastPage,
  type Follow,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  syncLast,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { asVersion5 } from '@/features/offline/__fixtures__/olderCopy';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { editionOf } from '@/features/offline/editions';
import { followOfEvent, heldFollows, stopFollowOf } from '@/features/offline/follows';
import { listItems } from '@/features/offline/queries';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';
import { captureConsole } from '@/testing/captureConsole';

afterEach(tearDown);

const MORNING = Date.parse('2026-12-16T07:00:00+01:00');
const [FIRST, SECOND] = ['01JFOLLOW00000000000000001', '01JFOLLOW00000000000000002'];

/** The app on the morning of 16 December, on a server that answers empty syncs. */
async function morning(folder?: string, token?: string): Promise<Harness> {
  const h = await setUp(folder, token);
  h.clock.ms = MORNING;
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  return h;
}

/** A sync, then the editions and the followed events that follow it. */
async function syncAll(h: Harness): Promise<void> {
  await h.engine.sync();
  await h.engine.idle();
}

/** The same app, its copy holding `follows`, the requests that brought them forgotten. */
async function holding(...follows: Follow[]): Promise<Harness> {
  const h = await morning();
  h.server.follows.kept = follows;
  await syncAll(h);
  h.server.follows.requests.length = 0;
  h.server.requests.length = 0;
  return h;
}

const heldIds = async (db: CacheDb) => (await heldFollows(db)).map(({ head }) => head.id);

describe('The copy holds the followed events and their threads', () => {
  test('A first refresh brings the follows', async () => {
    const h = await morning();
    const [first, second] = [aFollow({ id: FIRST }), aFollow({ id: SECOND })];
    h.server.follows.kept = [first, second];

    await syncAll(h);

    expect(h.server.follows.listsAsked).toBe(1);
    expect(h.server.follows.threadsAsked).toEqual([FIRST, SECOND]);
    expect(await heldFollows(h.db)).toEqual(
      [first, second].map((follow) => ({ head: followHeadOf(follow), thread: follow.thread })),
    );
  });

  test('A thread is asked again only when it grew', async () => {
    const threeSteps = ['2026-12-14', '2026-12-13', '2026-12-12'].map((day) => aFollowStep(day));
    const first = aFollow({ id: FIRST, thread: threeSteps });
    const second = aFollow({ id: SECOND });
    const h = await holding(first, second);
    const grown = aFollow({ id: FIRST, thread: [aFollowStep('2026-12-16'), ...threeSteps] });
    const stopped = { ...second, stopped_at: '2026-12-16T06:30:00Z', stopped_by: 'user' as const };
    h.server.follows.kept = [grown, stopped];

    await syncAll(h);

    expect(h.server.follows.threadsAsked).toEqual([FIRST]);
    const held = await heldFollows(h.db);
    expect(held.map(({ thread }) => thread.length)).toEqual([4, 1]);
    expect(held[1]?.head.stopped_at).toBe('2026-12-16T06:30:00Z');
  });

  test('A follow no longer listed leaves the copy', async () => {
    const second = aFollow({ id: SECOND });
    const h = await holding(aFollow({ id: FIRST }), second);
    h.server.follows.kept = [second];

    await syncAll(h);

    expect(await heldIds(h.db)).toEqual([SECOND]);
  });

  test('A server without follows changes nothing', async () => {
    const h = await morning();
    const output = captureConsole();

    await syncAll(h);

    expect(h.server.follows.listsAsked).toBe(1);
    expect(h.engine.getState().kind).toBe('upToDate');
    expect(await heldFollows(h.db)).toEqual([]);
    expect(output()).toBe('');
  });
});

describe('The follows never prevent the library from syncing', () => {
  test('A failure of the follows keeps the sync up to date', async () => {
    const follow = aFollow({ id: FIRST });
    const h = await holding(follow);
    const item = anItem();
    h.server.answer(answers.page(lastPage({ items: [item] }, 'T2')));
    h.server.follows.answer('list', answers.status(500));

    await syncAll(h);

    expect((await listItems(h.db)).map(({ summary }) => summary.id)).toEqual([item.id]);
    expect(h.engine.getState().kind).toBe('upToDate');
    expect(await heldIds(h.db)).toEqual([FIRST]);
  });

  test('A thread the server cannot give does not hold back the others', async () => {
    const h = await morning();
    h.server.follows.kept = [aFollow({ id: FIRST }), aFollow({ id: SECOND })];
    h.server.follows.answer(FIRST, answers.status(500), answers.json({ follows: [] }));

    await syncAll(h);
    const held = await heldFollows(h.db);
    expect(held.find(({ head }) => head.id === SECOND)?.thread).toHaveLength(1);
    expect(held.find(({ head }) => head.id === FIRST)?.thread).toEqual([]);
    await syncAll(h);

    expect(h.server.follows.threadsAsked).toEqual([FIRST, SECOND, FIRST]);
    expect((await heldFollows(h.db)).find(({ head }) => head.id === FIRST)?.thread).toEqual([]);
  });

  test.each([
    ['a stop at no readable time', { stopped_at: 'hier', stopped_by: 'user' as const }],
    ['a stop by nobody known', { stopped_at: '2026-12-16T05:00:00Z', stopped_by: 'other' }],
    ['a stop by nobody', { stopped_at: '2026-12-16T05:00:00Z', stopped_by: null }],
  ])('a list with %s leaves the copy as it was', async (_name, stop) => {
    const follow = aFollow({ id: FIRST });
    const h = await holding(follow);
    h.server.follows.answer(
      'list',
      answers.json({ follows: [{ ...followHeadOf(follow), ...stop }] }),
    );

    await syncAll(h);

    expect(await heldFollows(h.db)).toEqual([
      { head: followHeadOf(follow), thread: follow.thread },
    ]);
    expect(h.server.follows.threadsAsked).toEqual([]);
  });

  test('the editions that fail do not keep the follows from being asked', async () => {
    const h = await morning();
    h.server.follows.kept = [aFollow({ id: FIRST })];
    h.server.editions.answer('list', answers.noAnswer());

    await syncAll(h);

    expect(await heldIds(h.db)).toEqual([FIRST]);
  });
});

describe('The follows follow the life of the copy', () => {
  test('A copy of the former version gains the follows', async () => {
    const item = anItem();
    const edition = anEdition('2026-12-16');
    const first = await morning();
    first.server.editions.kept = [edition];
    await syncLast(first, { items: [item] }, 'T1');
    await first.engine.idle();
    await asVersion5(first.db);
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.editions.kept = [edition];
    h.server.answer(answers.noAnswer());
    await syncAll(h);
    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect((await listItems(h.db)).map(({ summary }) => summary.id)).toEqual([item.id]);
    expect((await editionOf(h.db, '2026-12-16'))?.edition).toEqual(edition);

    h.server.follows.kept = [aFollow({ id: FIRST })];
    await syncAll(h);

    expect(h.server.requests.map(({ syncToken }) => syncToken)).toEqual(['T1', 'T1']);
    // Asked again by the migration to version 7, for the identifiers of its events.
    expect(h.server.editions.daysAsked).toEqual(['2026-12-16']);
    expect(await heldIds(h.db)).toEqual([FIRST]);
  });

  test('A full resync keeps the follows', async () => {
    const h = await holding(aFollow({ id: FIRST }));
    const held = h.server.hold();
    h.server.answer(answers.expired(), held.answer);
    const seen: Promise<string[]>[] = [];
    h.engine.onApplied(() => seen.push(heldIds(h.db)));

    const syncing = h.engine.sync();
    await h.server.receivedRequests(2);
    expect(h.engine.getState().kind).toBe('resyncing');
    expect(await heldIds(h.db)).toEqual([FIRST]);
    held.release(answers.page(lastPage({ items: [anItem()] }, 'T2')));
    await syncing;
    await h.engine.idle();

    expect(await heldIds(h.db)).toEqual([FIRST]);
    expect(await Promise.all(seen)).not.toContainEqual([]);
  });

  test('Another token empties the follows', async () => {
    const first = await holding(aFollow({ id: FIRST }));
    await closeApp(first);

    const h = await morning(first.folder, 'token-b-0123456789abcdef0123456789');
    await h.engine.database();

    expect(await heldFollows(h.db)).toEqual([]);
  });
});

describe('What undoes a follow ends by itself (news-cards design D12)', () => {
  const EDITION = anEdition('2026-12-16');
  const EVENT = { section: 'general', position: 1 } as const;

  test.each([
    ['its creation waits for the network', false],
    ['it was stopped meanwhile, and waits too', true],
  ])('without network: %s', async (_case, stoppedBefore) => {
    const h = await holding();
    h.server.editions.kept = [EDITION];
    await syncAll(h);
    h.writes.networkOff = true;
    const id = await h.engine.follow({ date: '2026-12-16', madeAt: EDITION.made_at, ...EVENT });
    if (stoppedBefore) {
      await h.engine.changeFollow(id, true);
    }
    const listen = h.engine.onApplied.bind(h.engine);
    const stops: jest.Mock[] = [];
    jest.spyOn(h.engine, 'onApplied').mockImplementation((listener) => {
      const stop = jest.fn(listen(listener));
      stops.push(stop);
      return stop;
    });

    await stopFollowOf(h.engine, (follows) => followOfEvent(follows, EDITION, EVENT));

    expect((await h.follows.all()).map(({ kind, followId }) => [kind, followId])).toEqual([
      ['follow', id],
      ['stop', id],
    ]);
    expect(stops.map(({ mock }) => mock.calls.length)).toEqual([1]);
  });
});
