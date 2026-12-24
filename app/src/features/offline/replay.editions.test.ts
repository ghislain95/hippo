// « J'ai terminé » in the queue (offline-writes, news-today design D5): the copy and the queue on
// node:sqlite, the marks received by FakeWrites, the editions answered by `h.server.editions`.
import {
  anEdition,
  anItem,
  lastPage,
  type Edition,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  syncLast,
  tearDown,
  tempFolder,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { createQueueVersion2 } from '@/features/offline/__fixtures__/olderQueue';
import { heldEditions } from '@/features/offline/editions';
import { createItemWrites } from '@/features/offline/itemWrites';
import { CaptureQueue } from '@/features/offline/queue/CaptureQueue';
import { WriteQueue } from '@/features/offline/queue/WriteQueue';
import { copyFingerprint } from '@/features/offline/schema';
import { writeAnswers } from '@/testing/fakeWrites';

afterEach(tearDown);

const DAY = '2026-12-16';
const EDITION = anEdition(DAY);
const READ: Edition = { ...EDITION, read_at: '2026-12-16T06:12:00Z' };
const MARK = ['PUT', `/api/editions/${DAY}/read`, null];

async function opened(folder?: string, token?: string): Promise<Harness> {
  const h = await setUp(folder, token);
  h.clock.ms = Date.parse('2026-12-16T07:00:00+01:00');
  h.server.editions.kept = [EDITION];
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  h.writes.fallback = () => writeAnswers.ok({});
  return h;
}

/** The copy of the morning, its edition held, then the writes without network. */
async function offline(): Promise<Harness> {
  const h = await opened();
  await h.engine.sync();
  await h.engine.idle();
  h.writes.networkOff = true;
  return h;
}

/** The network is back, and the server gives the edition as read once it was marked. */
async function backOnline(h: Harness): Promise<void> {
  await h.engine.idle();
  h.writes.networkOff = false;
  h.server.editions.kept = [READ];
  h.engine.requestReplay();
  await h.engine.idle();
}

const isRead = async (h: Harness) => (await heldEditions(h.db))[0]?.read;
const received = (h: Harness) => h.writes.requests.map((r) => [r.method, r.path, r.body]);
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('A finished edition is queued and shown read at once', () => {
  test('An edition finished without network is sent later', async () => {
    const first = await offline();
    let toldRead: Promise<boolean | undefined> | null = null;
    first.engine.onApplied(() => (toldRead ??= isRead(first)));
    await first.engine.finishEdition(DAY);
    expect(await toldRead).toBe(true);
    await first.engine.idle();
    expect(received(first)).toEqual([]);
    await closeApp(first);

    const h = await opened(first.folder);
    await h.engine.database();
    expect(await isRead(h)).toBe(true);
    const shown: Promise<boolean | undefined>[] = [];
    h.engine.onApplied(() => shown.push(isRead(h)));
    // The server still gives it as not read at the first sync, before the mark is sent.
    await h.engine.sync();
    expect(await isRead(h)).toBe(true);
    h.server.editions.kept = [READ];
    await h.engine.idle();

    expect(received(h)).toEqual([MARK]);
    expect(await isRead(h)).toBe(true);
    expect(await Promise.all(shown)).not.toContain(false);
    expect(await h.editionReads.days()).toEqual(new Set());
  });

  test('A refresh does not undo an edition just finished', async () => {
    const h = await opened();
    await h.engine.sync();
    await h.engine.idle();
    const page = h.server.hold();
    h.server.answer(page.answer);
    const syncing = h.engine.sync();
    await h.server.receivedRequests(2);
    const shown: Promise<boolean | undefined>[] = [];
    h.engine.onApplied(() => shown.push(isRead(h)));

    await h.engine.finishEdition(DAY);
    expect(received(h)).toEqual([]);
    const [mark, list] = [h.writes.hold(), h.server.hold()];
    h.writes.answer(mark.answer);
    h.server.editions.answer('list', list.answer);
    page.release(answers.page(lastPage({}, 'T2')));
    await syncing;
    await h.writes.receivedRequests(1);
    await h.server.editions.receivedRequests(3);
    list.release(answers.json({ editions: [EDITION] }));
    await pause();
    expect(await isRead(h)).toBe(true);

    h.server.editions.kept = [READ];
    mark.release(writeAnswers.ok({}));
    await h.engine.idle();

    expect(received(h)).toEqual([MARK]);
    expect(await isRead(h)).toBe(true);
    expect(await Promise.all(shown)).not.toContain(false);
    expect(await h.editionReads.days()).toEqual(new Set());
  });

  test('a list read before the mark was accepted does not undo it either', async () => {
    const h = await opened();
    await h.engine.sync();
    await h.engine.idle();
    const [mark, capture, list] = [h.writes.hold(), h.writes.hold(), h.server.hold()];
    h.writes.answer(mark.answer, capture.answer);
    h.server.editions.answer('list', list.answer);

    await h.engine.finishEdition(DAY);
    await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
    await h.writes.receivedRequests(1);
    await h.engine.sync();
    await h.server.editions.receivedRequests(3);
    // Accepted after the list was asked; the capture on its way keeps the next sync from starting.
    mark.release(writeAnswers.ok({}));
    await h.writes.receivedRequests(2);
    list.release(answers.json({ editions: [EDITION] }));
    await pause();
    expect(await isRead(h)).toBe(true);
    expect(await h.editionReads.days()).toEqual(new Set([DAY]));

    h.server.editions.kept = [READ];
    capture.release(writeAnswers.created({}));
    await h.engine.idle();

    expect(await isRead(h)).toBe(true);
    expect(await h.editionReads.days()).toEqual(new Set());
  });

  test('An edition finished twice is sent once', async () => {
    const h = await offline();
    await h.engine.finishEdition(DAY);
    await h.engine.finishEdition(DAY);

    await backOnline(h);

    expect(received(h)).toEqual([MARK]);
  });

  test('several editions are sent in the order they were finished', async () => {
    const h = await offline();
    for (const day of ['2026-12-15', '2026-12-16', '2026-12-14']) {
      h.clock.ms += 1000;
      await h.engine.finishEdition(day);
    }

    await backOnline(h);

    expect(h.writes.requests.map((r) => r.path)).toEqual([
      '/api/editions/2026-12-15/read',
      '/api/editions/2026-12-16/read',
      '/api/editions/2026-12-14/read',
    ]);
  });

  test('A finish cut between the queue and the copy is shown at the next opening', async () => {
    const first = await offline();
    await first.editionReads.add(DAY, first.clock.ms);
    expect(await isRead(first)).toBe(false);
    await closeApp(first);

    const h = await opened(first.folder);
    h.writes.networkOff = true;
    await h.engine.database();

    expect(await isRead(h)).toBe(true);
  });

  test('The finish goes after the item writes and before the captures', async () => {
    const h = await offline();
    const item = anItem();
    await syncLast(h, { items: [item] }, 'T1');
    await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
    await h.engine.finishEdition(DAY);
    await createItemWrites(h.engine).setPinned(item.id, true);

    await backOnline(h);

    expect(h.writes.requests.map((r) => [r.method, r.path])).toEqual([
      ['PATCH', `/api/items/${item.id}`],
      ['PUT', `/api/editions/${DAY}/read`],
      ['POST', '/api/items'],
    ]);
  });
});

describe('The finish of an edition deleted meanwhile is dropped silently', () => {
  test.each([404, 400])(
    'An edition deleted meanwhile drops its finish: answered %d',
    async (status) => {
      const h = await offline();
      const said: unknown[] = [];
      h.engine.onRefusals((refusals) => said.push(refusals));
      h.engine.onCaptureNotice((notice) => {
        // The note sent after the finish is settled: nothing the app says by itself.
        if (notice.kind !== 'settled') {
          said.push(notice);
        }
      });
      await h.engine.finishEdition(DAY);
      await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
      await h.engine.idle();
      h.writes.answer(writeAnswers.problem(status));
      h.writes.networkOff = false;
      h.server.editions.kept = [];

      h.engine.requestReplay();
      await h.engine.idle();

      expect(h.writes.requests.map((r) => r.path)).toEqual([
        `/api/editions/${DAY}/read`,
        '/api/items',
      ]);
      expect(await h.editionReads.days()).toEqual(new Set());
      expect(said).toEqual([]);
    },
  );

  test.each([
    ['408', writeAnswers.problem(408)],
    ['429', writeAnswers.problem(429)],
    ['500', writeAnswers.problem(500)],
    ['503', writeAnswers.problem(503)],
    ['a body that is not JSON', writeAnswers.text(200, '<html></html>')],
  ])('A finish the server fails on does not hold back the captures: %s', async (_name, answer) => {
    const h = await offline();
    await h.engine.finishEdition(DAY);
    await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
    await h.engine.idle();
    h.writes.networkOff = false;
    // The sync after the capture's answer brings one more replay.
    h.writes.answer(answer, writeAnswers.created({}), answer);

    h.engine.requestReplay();
    await h.engine.idle();

    expect(h.writes.requests.map((r) => r.path)).toEqual([MARK[1], '/api/items', MARK[1]]);
    expect(await h.captures.all()).toEqual([]);
    expect(await h.editionReads.days()).toEqual(new Set([DAY]));
    expect(await isRead(h)).toBe(true);
  });

  test.each([
    ['a refused token', writeAnswers.problem(401)],
    ['no answer', writeAnswers.noAnswer()],
  ])('a finish stopped by %s stops the replay', async (_name, answer) => {
    const h = await offline();
    await h.engine.finishEdition(DAY);
    await h.engine.capture({ kind: 'note', note: 'Idée', isPrivate: false });
    await h.engine.idle();
    h.writes.networkOff = false;
    h.writes.answer(answer);

    h.engine.requestReplay();
    await h.engine.idle();

    expect(received(h)).toEqual([MARK]);
    expect(await h.captures.all()).toHaveLength(1);
    expect(await h.editionReads.days()).toEqual(new Set([DAY]));
  });

  test('A server that fails keeps the finish', async () => {
    const h = await offline();
    await h.engine.finishEdition(DAY);
    await h.engine.idle();
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.problem(500), writeAnswers.problem(401), writeAnswers.ok({}));

    for (const sent of [1, 2, 3]) {
      if (sent === 3) {
        h.server.editions.kept = [READ];
      }
      h.engine.requestReplay();
      await h.engine.idle();
      expect(h.writes.requests).toHaveLength(sent);
      expect(await h.editionReads.days()).toEqual(new Set(sent === 3 ? [] : [DAY]));
      expect(await isRead(h)).toBe(true);
    }
  });
});

describe('The queue keeps what waits when it learns the editions', () => {
  test('A queue of the former version keeps its writes', async () => {
    const folder = tempFolder();
    const item = anItem();
    const older = await createQueueVersion2(folder, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));
    await new WriteQueue(older).setPinned(item.id, true, 1);
    const captures = new CaptureQueue(older);
    const clientId = await captures.newId(1);
    const note = {
      note: 'Idée',
      is_private: false,
      client_id: clientId,
      source: 'manual' as const,
    };
    await captures.add({ clientId, kind: 'note', body: note }, { capturedMs: 1, knownMs: null });
    await older.close();

    const h = await opened(folder);
    h.writes.networkOff = true;
    await h.engine.finishEdition(DAY);
    await backOnline(h);

    expect(received(h)).toEqual([
      ['PATCH', `/api/items/${item.id}`, { is_pinned: true }],
      MARK,
      ['POST', '/api/items', note],
    ]);
  });

  test('Another token empties the finishes', async () => {
    const first = await offline();
    await first.engine.finishEdition(DAY);
    await closeApp(first);
    expect(first.writes.requests).toEqual([]);

    const h = await opened(first.folder, 'token-b-0123456789abcdef0123456789');

    expect(await h.editionReads.days()).toEqual(new Set());
    await h.engine.sync();
    await h.engine.idle();
    expect(h.writes.requests).toEqual([]);
  });
});
