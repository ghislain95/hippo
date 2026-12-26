// The captures of the queue (offline-writes, app-capture design D1 to D9): a real copy and queue
// on node:sqlite, the real engine, the syncs answered by FakeSyncServer, the captures and their
// images by FakeWrites, the images on the file system's fake.
import { anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import {
  imageOptions,
  setUp,
  syncLast,
  tearDown,
  tempFolder,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { createQueueVersion1 } from '@/features/offline/__fixtures__/olderQueue';
import type { CaptureDraft, CaptureNotice, CaptureToSend } from '@/features/offline/captures';
import { createItemWrites } from '@/features/offline/itemWrites';
import { listItems } from '@/features/offline/queries';
import { WriteQueue } from '@/features/offline/queue/WriteQueue';
import type { Refusal } from '@/features/offline/replay';
import { copyFingerprint } from '@/features/offline/schema';
import { createSyncEngine } from '@/features/offline/sync';
import { captureConsole } from '@/testing/captureConsole';
import { cacheFiles, emptyCaches, failCopies, putCacheFile } from '@/testing/fakeFileSystem';
import { writeAnswers } from '@/testing/fakeWrites';

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await tearDown();
});

const ULID = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/;
const TOKEN_B = 'token-b-0123456789abcdef0123456789';
const BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

type Settled = Omit<Extract<CaptureNotice, { kind: 'settled' }>, 'kind'>;
type Offline = Harness & {
  refusals: Refusal[][];
  /** What the app would say; the captures the server settled are apart. */
  notices: CaptureNotice[];
  settled: Settled[];
};

/** Records what the app would say. */
function listening(h: Harness): Offline {
  const refusals: Refusal[][] = [];
  const notices: CaptureNotice[] = [];
  const settled: Settled[] = [];
  h.engine.onRefusals((run) => refusals.push(run));
  h.engine.onCaptureNotice((notice) => {
    if (notice.kind === 'settled') {
      settled.push({ clientId: notice.clientId, accepted: notice.accepted });
    } else {
      notices.push(notice);
    }
  });
  return { ...h, refusals, notices, settled };
}

/**
 * A copy synced once, the server of the writes out of reach; once back, it creates an item for
 * each capture, and each later sync answers an empty last page.
 */
async function offline(items: Item[] = [], folder?: string): Promise<Offline> {
  const h = await setUp(folder);
  await syncLast(h, { items }, 'T1');
  h.writes.networkOff = true;
  h.writes.fallback = () => writeAnswers.created(anItem());
  h.server.fallback = () => answers.page(lastPage({}, 'T2'));
  // The replay and the editions that follow the sync end before the test starts.
  await h.engine.idle();
  return listening(h);
}

/** The replays asked have ended; then the network is back and a sync succeeds. */
async function backOnline(h: Harness): Promise<void> {
  await h.engine.idle();
  h.writes.networkOff = false;
  await h.engine.sync();
  await h.engine.idle();
}

/** The app closed, then opened again on the same phone, with `token`. */
async function relaunched(h: Harness, token?: string): Promise<Offline> {
  await h.engine.idle();
  await h.db.close();
  await h.queueDb.close();
  const again = await setUp(h.folder, token);
  again.writes.fallback = () => writeAnswers.created(anItem());
  again.server.fallback = () => answers.page(lastPage({}, 'T3'));
  return listening(again);
}

const aNote = (note: string, isPrivate = false): CaptureDraft => ({
  kind: 'note',
  note,
  isPrivate,
});
const aLink = (url: string, userNote = '', isPrivate = false): CaptureDraft => ({
  kind: 'link',
  url,
  userNote,
  isPrivate,
});

/** A photo the picker gave, of the library's `name`. */
function anImage(isPrivate = false, name = 'photo.png'): CaptureDraft {
  return {
    kind: 'image',
    uri: putCacheFile(`ImagePicker/${name}`, BYTES),
    format: 'png',
    userNote: '',
    isPrivate,
  };
}

/** An engine on the files of `h` whose queue can be made to fail, as a full disk does. */
function onFaultyQueue(h: Harness) {
  const { db, faults } = faultyDb(h.queueDb);
  const engine = createSyncEngine({
    openDb: async () => h.db,
    openQueue: async () => db,
    client: h.server.client,
    writeClient: h.writes.client,
    ...imageOptions(),
  });
  const fail = () => {
    throw new Error('Injected failure');
  };
  return { ...listening({ ...h, engine }), faults, fail };
}

const bodies = (h: Harness) => h.writes.requests.map((request) => request.body);
/** What identifies each request: the text of a note, the URL of a link, else its body. */
const sent = (h: Harness) =>
  h.writes.requests.map(({ body }) => {
    const { note, url, image } = body as { note?: string; url?: string; image?: unknown };
    return note ?? url ?? (image === undefined ? body : 'image');
  });
const states = async (h: Harness) => (await h.engine.capturesToSend()).map((c) => c.state);

async function only(h: Harness): Promise<CaptureToSend> {
  const [capture, ...others] = await h.engine.capturesToSend();
  if (capture === undefined || others.length > 0) {
    throw new Error('Expected one capture to send');
  }
  return capture;
}

describe('A capture is queued with its capture id', () => {
  test('A capture outlives the app', async () => {
    const first = await offline();
    await first.engine.capture(aNote('Idée'));
    await first.engine.idle();
    const { clientId } = await only(first);
    expect(clientId).toMatch(ULID);
    expect(first.writes.requests).toEqual([]);

    const h = await relaunched(first);
    await h.engine.sync();
    await h.engine.idle();

    expect(h.writes.requests.map((r) => [r.method, r.path, r.body])).toEqual([
      [
        'POST',
        '/api/items',
        { note: 'Idée', is_private: false, client_id: clientId, source: 'manual' },
      ],
    ]);
  });
});

describe("A capture is sent as the contract's capture", () => {
  test('A private link with a note is sent', async () => {
    const h = await offline();
    h.writes.networkOff = false;

    await h.engine.capture(aLink(' https://example.com/a ', ' à tester\n', true));
    const { clientId } = await only(h);
    await h.engine.idle();

    expect(h.writes.jsonTexts).toEqual([
      `{"url":"https://example.com/a","user_note":"à tester","is_private":true,"client_id":"${clientId}","source":"manual"}`,
    ]);
    expect(h.writes.requests[0]?.authorization).toBe(`Bearer ${TEST_TOKEN}`);
  });

  test('a blank capture note is left out', async () => {
    const h = await offline();
    h.writes.networkOff = false;

    await h.engine.capture(aLink('https://example.com/a', ' \n '));
    await h.engine.idle();

    expect(bodies(h)).toEqual([
      {
        url: 'https://example.com/a',
        is_private: false,
        client_id: expect.stringMatching(ULID),
        source: 'manual',
      },
    ]);
  });

  test('An image is sent whole', async () => {
    const h = await offline();
    h.writes.networkOff = false;

    await h.engine.capture(anImage());
    const { clientId } = await only(h);
    await h.engine.idle();

    expect(h.writes.requests).toEqual([
      {
        method: 'POST',
        path: '/api/items',
        body: {
          image: { name: `${clientId}.png`, type: 'image/png', bytes: BYTES },
          is_private: 'false',
          client_id: clientId,
          source: 'manual',
        },
        authorization: `Bearer ${TEST_TOKEN}`,
        aborted: false,
      },
    ]);
  });
});

describe('The captures are sent after the item writes, in their order', () => {
  test('Writes leave before captures', async () => {
    const item = anItem();
    const h = await offline([item]);
    await h.engine.capture(aLink('https://example.com/a'));
    await createItemWrites(h.engine).setPinned(item.id, true);
    await h.engine.capture(aNote('Idée'));

    await backOnline(h);

    expect(sent(h)).toEqual([{ is_pinned: true }, 'https://example.com/a', 'Idée']);
  });

  test('a write that must wait keeps the captures waiting with it', async () => {
    const item = anItem();
    const h = await offline([item]);
    await createItemWrites(h.engine).setPinned(item.id, true);
    await h.engine.capture(aNote('Idée'));
    h.writes.answer(writeAnswers.problem(503));

    await backOnline(h);

    expect(sent(h)).toEqual([{ is_pinned: true }]);
    expect(await states(h)).toEqual([{ kind: 'waiting' }]);
  });
});

describe('A change made while the captures leave waits for one of them at most', () => {
  /** Two images leaving, the first one held by the server; `release` lets it be accepted. */
  async function sendingImages() {
    const item = anItem();
    const h = await offline([item]);
    await h.engine.capture(anImage(false, 'a.png'));
    await h.engine.capture(anImage(false, 'b.png'));
    await h.engine.idle();
    const image = h.writes.hold();
    h.writes.networkOff = false;
    h.writes.answer(image.answer);
    h.engine.requestReplay();
    await h.writes.receivedRequests(1);
    const release = () => image.release(writeAnswers.created(anItem()));
    return { h, item, release };
  }
  const paths = (h: Harness) => h.writes.requests.map(({ method, path }) => `${method} ${path}`);

  test('A change made while images leave goes before the next one', async () => {
    const { h, item, release } = await sendingImages();
    const [first, second] = (await h.captures.all()).map(({ clientId }) => clientId);
    h.server.fallback = () => answers.noAnswer();

    await createItemWrites(h.engine).setPinned(item.id, true);
    release();
    await h.engine.idle();

    expect(paths(h)).toEqual(['POST /api/items', `PATCH /api/items/${item.id}`, 'POST /api/items']);
    expect([bodies(h)[0], bodies(h)[2]]).toEqual([
      expect.objectContaining({ client_id: first }),
      expect.objectContaining({ client_id: second }),
    ]);
  });

  test('during a sync it waits for its end, the captures going on', async () => {
    const { h, item, release } = await sendingImages();
    const page = h.server.hold();
    h.server.answer(page.answer);
    const synced = h.engine.sync();

    await createItemWrites(h.engine).setPinned(item.id, true);
    release();
    await h.writes.receivedRequests(2);
    expect(paths(h)).toEqual(['POST /api/items', 'POST /api/items']);

    page.release(answers.page(lastPage({}, 'T3')));
    await synced;
    await h.engine.idle();
    expect(paths(h).slice(2)).toEqual([`PATCH /api/items/${item.id}`]);
  });
});

describe('A capture sent twice makes one item', () => {
  test('A lost answer is sent again unchanged', async () => {
    const h = await offline();
    const item = anItem({ kind: 'note' });
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.never(), writeAnswers.ok(item));
    jest.useFakeTimers();

    await h.engine.capture(aNote('Idée'));
    await h.writes.receivedRequests(1);
    await jest.advanceTimersByTimeAsync(14_900);
    expect(h.writes.requests.map((r) => r.aborted)).toEqual([false]);
    await jest.advanceTimersByTimeAsync(100);
    jest.useRealTimers();
    await h.engine.idle();
    expect(h.writes.requests.map((r) => r.aborted)).toEqual([true]);
    expect(await states(h)).toEqual([{ kind: 'waiting' }]);

    h.server.answer(
      answers.page(lastPage({}, 'T2')),
      answers.page(lastPage({ items: [item] }, 'T3')),
    );
    await h.engine.sync();
    await h.engine.idle();

    expect(h.writes.jsonTexts).toHaveLength(2);
    expect(h.writes.jsonTexts[1]).toBe(h.writes.jsonTexts[0]);
    expect(await h.engine.capturesToSend()).toEqual([]);
    expect((await listItems(h.db)).map((e) => e.summary.id)).toEqual([item.id]);
    expect(h.notices).toEqual([]);
  });

  test('A capture replayed after its item was deleted creates it again', async () => {
    const h = await offline();
    const [lost, created] = [anItem({ kind: 'note' }), anItem({ kind: 'note' })];
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.noAnswer());
    await h.engine.capture(aNote('Idée'));
    await h.engine.idle();
    // The server had created the item: a sync brings it, the replay after it gets no answer.
    h.writes.networkOff = true;
    h.server.answer(answers.page(lastPage({ items: [lost] }, 'T2')));
    await h.engine.sync();
    await h.engine.idle();
    await createItemWrites(h.engine).forgetItem(lost.id);

    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.created(created));
    h.server.answer(
      answers.page(lastPage({ deletedItems: [lost.id] }, 'T3')),
      answers.page(lastPage({ items: [created] }, 'T4')),
    );
    await h.engine.sync();
    await h.engine.idle();

    expect(sent(h)).toEqual(['Idée', 'Idée']);
    expect((await listItems(h.db)).map((e) => e.summary.id)).toEqual([created.id]);
    expect(await h.engine.capturesToSend()).toEqual([]);
    expect([h.notices, h.refusals]).toEqual([[], []]);
  });
});

describe('A capture the server refuses is kept, not sent again', () => {
  test('The captures after a refused one are still sent', async () => {
    const h = await offline();
    await h.engine.capture(aLink('https://example.com/a'));
    await h.engine.capture(aLink('https://example.com/b'));
    h.writes.answer(
      writeAnswers.problem(400, 'urn:hippo:problem:invalid-url', "L'URL n'est pas valide."),
    );

    await backOnline(h);
    h.engine.requestReplay();
    await h.engine.idle();

    expect(sent(h)).toEqual(['https://example.com/a', 'https://example.com/b']);
    // The second one was accepted, and left with the sync after its answer.
    expect(await only(h)).toMatchObject({
      kind: 'link',
      url: 'https://example.com/a',
      state: { kind: 'refused', status: 400, detail: "L'URL n'est pas valide." },
    });
    expect([h.notices, h.refusals]).toEqual([[], []]);
  });

  test('a refusal without a reason keeps its status, a 404 included', async () => {
    const h = await offline();
    await h.engine.capture(aNote('Idée'));
    await h.engine.capture(anImage());
    h.writes.answer(writeAnswers.text(404, '<html>Not found</html>'), writeAnswers.problem(413));

    await backOnline(h);

    expect(await states(h)).toEqual([
      { kind: 'refused', status: 404, detail: null },
      { kind: 'refused', status: 413, detail: null },
    ]);
  });

  test('a refused image stays with its capture across a relaunch, until it is removed', async () => {
    const first = await offline();
    await first.engine.capture(anImage());
    first.writes.answer(writeAnswers.problem(413));
    await backOnline(first);

    const h = await relaunched(first);
    await h.engine.sync();
    await h.engine.idle();

    const { clientId, state } = await only(h);
    expect(state).toEqual({ kind: 'refused', status: 413, detail: null });
    expect(cacheFiles()).toEqual([`captures/${clientId}.png`]);
    expect([h.writes.requests, h.notices]).toEqual([[], []]);
    expect(await h.engine.removeCapture(clientId)).toBe(true);
    expect(cacheFiles()).toEqual([]);
  });
});

describe('Without a usable answer the captures are kept for later', () => {
  test('A server error keeps the capture', async () => {
    const h = await offline();
    await h.engine.capture(aNote('Un'));
    await h.engine.capture(aNote('Deux'));
    h.writes.answer(writeAnswers.problem(500));

    await backOnline(h);
    expect(sent(h)).toEqual(['Un']);
    expect(await states(h)).toEqual([{ kind: 'waiting' }, { kind: 'waiting' }]);

    // The sync the replay asks after its answers is held: the accepted captures are still there.
    const sync = h.server.hold();
    h.server.answer(sync.answer);
    const syncsBefore = h.server.requests.length;
    h.engine.requestReplay();
    await h.server.receivedRequests(syncsBefore + 1);

    expect(sent(h)).toEqual(['Un', 'Un', 'Deux']);
    expect((await states(h)).map((state) => state.kind)).toEqual(['accepted', 'accepted']);
    sync.release(answers.page(lastPage({}, 'T3')));
    await h.engine.idle();
    expect(await h.engine.capturesToSend()).toEqual([]);
  });

  test.each([302, 401, 408, 429, 503])('a %i keeps the captures', async (status) => {
    const h = await offline();
    await h.engine.capture(aNote('Un'));
    await h.engine.capture(aNote('Deux'));
    h.writes.answer(writeAnswers.problem(status));

    await backOnline(h);

    expect(sent(h)).toEqual(['Un']);
    expect(await states(h)).toEqual([{ kind: 'waiting' }, { kind: 'waiting' }]);
  });

  test('A slow image is given more time than a note', async () => {
    const h = await offline();
    h.writes.networkOff = false;
    const image = h.writes.hold();
    h.writes.answer(image.answer);
    const sync = h.server.hold();
    h.server.answer(sync.answer);
    const syncsBefore = h.server.requests.length;
    jest.useFakeTimers();

    await h.engine.capture(anImage());
    await h.writes.receivedRequests(1);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(await states(h)).toEqual([{ kind: 'sending' }]);
    const item = anItem({ kind: 'image' });
    image.release(writeAnswers.created(item));
    await h.server.receivedRequests(syncsBefore + 1);
    jest.useRealTimers();

    expect(await states(h)).toEqual([{ kind: 'accepted', itemId: item.id }]);
    expect(h.writes.requests.map((r) => r.aborted)).toEqual([false]);
    sync.release(answers.page(lastPage({}, 'T3')));
    await h.engine.idle();
    expect(sent(h)).toEqual(['image']);
  });

  test('An image without answer is given up after 330 seconds', async () => {
    const h = await offline();
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.never());
    jest.useFakeTimers();

    await h.engine.capture(anImage());
    await h.writes.receivedRequests(1);
    await jest.advanceTimersByTimeAsync(329_000);
    expect(h.writes.requests.map((r) => r.aborted)).toEqual([false]);
    await jest.advanceTimersByTimeAsync(1_000);
    jest.useRealTimers();
    await h.engine.idle();

    expect(h.writes.requests.map((r) => r.aborted)).toEqual([true]);
    expect(await states(h)).toEqual([{ kind: 'waiting' }]);
    expect(cacheFiles()).toHaveLength(1);
  });

  test('an accepted answer that is no item is not sent again', async () => {
    const h = await offline();
    await h.engine.capture(aNote('Idée'));
    h.writes.answer(writeAnswers.text(200, '<html></html>'));

    await backOnline(h);

    expect(sent(h)).toEqual(['Idée']);
    expect(await h.engine.capturesToSend()).toEqual([]);
  });
});

describe('The images of the queue live with it and leave with it', () => {
  test('An accepted image leaves no file', async () => {
    const h = await offline();
    await h.engine.capture(anImage());
    expect(cacheFiles()).toEqual([expect.stringMatching(/^captures\/[0-9A-Z]{26}\.png$/)]);

    await backOnline(h);

    expect(sent(h)).toEqual(['image']);
    expect(cacheFiles()).toEqual([]);
  });

  test('An image without a capture is deleted at launch', async () => {
    const first = await offline();
    putCacheFile('captures/01M7A5K2800000000000000000.png', BYTES);

    const h = await relaunched(first);
    await h.engine.sync();
    await h.engine.idle();

    expect(cacheFiles()).toEqual([]);
    expect(h.writes.requests).toEqual([]);
    expect(h.notices).toEqual([]);
  });

  test('a photo chosen before the stores are open is still there once they are', async () => {
    const h = await setUp();
    let open: () => void = () => undefined;
    const opening = new Promise<void>((resolve) => {
      open = resolve;
    });
    const engine = createSyncEngine({
      openDb: () => opening.then(() => h.db),
      openQueue: async () => h.queueDb,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
    });
    const stores = engine.database();
    const draft = anImage();

    open();
    await stores;
    await engine.capture(draft);

    expect((await engine.capturesToSend()).map((capture) => capture.kind)).toEqual(['image']);
    await engine.idle();
  });

  test('a lost image is said even when the next one cannot be dropped', async () => {
    const first = await offline();
    await first.engine.capture(anImage());
    await first.engine.capture(anImage());
    await first.engine.idle();
    emptyCaches();
    await first.db.close();
    await first.queueDb.close();
    const h = onFaultyQueue(await setUp(first.folder));
    let drops = 0;
    h.faults.beforeWrite = () => {
      drops += 1;
      if (drops === 2) {
        h.fail();
      }
    };

    await h.engine.database();

    expect(drops).toBe(2);
    expect(await h.captures.all()).toHaveLength(1);
    expect(h.notices).toEqual([{ kind: 'imageLost' }]);
  });

  test('an acceptance that cannot be written keeps the image for the next sending', async () => {
    const h = onFaultyQueue(await offline());
    h.writes.networkOff = false;
    h.writes.fallback = () => {
      h.faults.beforeWrite = h.fail;
      return writeAnswers.created(anItem());
    };

    await h.engine.capture(anImage());
    await h.engine.idle();

    expect(sent(h)).toEqual(['image']);
    expect(await states(h)).toEqual([{ kind: 'waiting' }]);
    expect(cacheFiles()).toHaveLength(1);

    h.faults.beforeWrite = undefined;
    h.writes.fallback = () => writeAnswers.ok(anItem());
    h.engine.requestReplay();
    await h.engine.idle();
    expect(sent(h)).toEqual(['image', 'image']);
    expect(cacheFiles()).toEqual([]);
  });

  test('the image of a waiting capture is kept at launch', async () => {
    const first = await offline();
    await first.engine.capture(anImage());

    const h = await relaunched(first);
    await h.engine.sync();
    await h.engine.idle();

    expect(sent(h)).toEqual(['image']);
  });

  test('an image iOS deleted drops its capture at launch, said once', async () => {
    const first = await offline();
    await first.engine.capture(anImage());
    await first.engine.capture(anImage());
    await first.engine.capture(aNote('Idée'));
    await first.engine.idle();
    emptyCaches();

    const h = await relaunched(first);
    await h.engine.sync();
    await h.engine.idle();

    expect(h.notices).toEqual([{ kind: 'imageLost' }]);
    expect(sent(h)).toEqual(['Idée']);
    expect(await h.engine.capturesToSend()).toEqual([]);

    const again = await relaunched(h);
    await again.engine.sync();
    await again.engine.idle();
    expect(again.notices).toEqual([]);
  });

  test('an image iOS deleted while the app runs drops its capture at the next replay', async () => {
    const h = await offline();
    await h.engine.capture(anImage());
    await h.engine.capture(aNote('Idée'));
    await h.engine.idle();
    emptyCaches();

    await backOnline(h);

    expect(h.notices).toEqual([{ kind: 'imageLost' }]);
    expect(sent(h)).toEqual(['Idée']);
    expect(await h.engine.capturesToSend()).toEqual([]);
  });

  test('a notice given before anyone listens is said to the first who does', async () => {
    const first = await offline();
    await first.engine.capture(anImage());
    await first.engine.idle();
    emptyCaches();
    await first.db.close();
    await first.queueDb.close();

    const h = await setUp(first.folder);
    await h.engine.database();

    expect(listening(h).notices).toEqual([{ kind: 'imageLost' }]);
    expect(listening(h).notices).toEqual([]);
  });
});

describe('A refused write is said once', () => {
  test('before the images leave, which may take minutes', async () => {
    const item = anItem();
    const h = await offline([item]);
    await createItemWrites(h.engine).setPinned(item.id, true);
    await h.engine.capture(anImage());
    await h.engine.idle();
    const image = h.writes.hold();
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.problem(400), image.answer);

    await h.engine.sync();
    await h.writes.receivedRequests(2);
    expect(h.refusals).toEqual([[{ kind: 'pin', problemType: 'about:blank' }]]);

    image.release(writeAnswers.created(anItem()));
    await h.engine.idle();
    expect(h.refusals).toHaveLength(1);
  });

  test('even when its row cannot be deleted', async () => {
    const item = anItem();
    const h = onFaultyQueue(await offline([item]));
    await createItemWrites(h.engine).setPinned(item.id, true);
    await h.engine.idle();
    h.faults.beforeWrite = h.fail;
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.problem(400));

    h.engine.requestReplay();
    await h.engine.idle();

    expect(h.refusals).toEqual([[{ kind: 'pin', problemType: 'about:blank' }]]);
  });
});

describe('A new version of the queue keeps what waits in it', () => {
  test('A pin pending before the update is still sent', async () => {
    const item = anItem();
    const folder = tempFolder();
    const older = await createQueueVersion1(folder, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));
    await new WriteQueue(older).setPinned(item.id, true, 1);
    await older.close();

    const h = await offline([item], folder);
    await backOnline(h);
    await h.engine.capture(aNote('Idée'));
    await h.engine.idle();

    expect(sent(h)).toEqual([{ is_pinned: true }, 'Idée']);
  });
});

describe('The captures are bound to the token they were made with', () => {
  test('A capture made with another token is never sent', async () => {
    const first = await offline();
    await first.engine.capture(aNote('Idée'));
    await first.engine.capture(anImage());

    const h = await relaunched(first, TOKEN_B);
    await h.engine.sync();
    await h.engine.idle();

    expect(h.writes.requests).toEqual([]);
    expect(await h.engine.capturesToSend()).toEqual([]);
    expect(cacheFiles()).toEqual([]);
    expect(h.notices).toEqual([]);
  });
});

describe('A private capture goes to the server only', () => {
  test('A private image is sent as private', async () => {
    const h = await offline();
    await h.engine.capture(anImage(true));

    await backOnline(h);

    expect(bodies(h)).toEqual([expect.objectContaining({ is_private: 'true' })]);
    expect(h.writes.requests.filter((r) => /\/(analyze|retry)$/.test(r.path))).toEqual([]);
  });
});

describe('The captures to send', () => {
  test('are given in their order, with what they hold and when they were made', async () => {
    const h = await offline();
    const start = h.clock.ms;
    await h.engine.capture(aLink('https://example.com/a', 'à tester'));
    h.clock.ms += 60_000;
    await h.engine.capture(aNote('Idée\nsuite', true));
    h.clock.ms += 60_000;
    await h.engine.capture(anImage());
    await h.engine.idle();

    const waiting = { clientId: expect.stringMatching(ULID), state: { kind: 'waiting' } };
    expect(await h.engine.capturesToSend()).toEqual([
      {
        ...waiting,
        kind: 'link',
        url: 'https://example.com/a',
        isPrivate: false,
        capturedMs: start,
      },
      {
        ...waiting,
        kind: 'note',
        note: 'Idée\nsuite',
        isPrivate: true,
        capturedMs: start + 60_000,
      },
      {
        ...waiting,
        kind: 'image',
        format: 'png',
        size: BYTES.length,
        isPrivate: false,
        capturedMs: start + 120_000,
      },
    ]);
  });

  test('an accepted capture stays until the copy holds its item, whatever a failed sync', async () => {
    const h = await offline();
    const item = anItem();
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.created(item));
    h.server.answer(answers.noAnswer());
    await h.engine.capture(aLink('https://example.com/a'));
    await h.engine.idle();
    expect(await states(h)).toEqual([{ kind: 'accepted', itemId: item.id }]);

    // The item arrives with a page that is not the last one: its card is enough.
    const last = h.server.hold();
    h.server.answer(
      answers.page({ ...lastPage({ items: [item] }, 'T2'), next_cursor: 'C1', sync_token: null }),
      last.answer,
    );
    const syncsBefore = h.server.requests.length;
    const syncing = h.engine.sync();
    await h.server.receivedRequests(syncsBefore + 2);
    expect(await h.captures.all()).toHaveLength(1);
    expect(await h.engine.capturesToSend()).toEqual([]);

    last.release(answers.page(lastPage({}, 'T3')));
    await syncing;
    expect(await h.captures.all()).toEqual([]);
  });

  test('a capture accepted during a sync already started outlives the end of that sync', async () => {
    const h = await offline();
    const item = anItem();
    h.writes.networkOff = false;
    const answer = h.writes.hold();
    h.writes.answer(answer.answer);
    await h.engine.capture(aNote('Idée'));
    await h.writes.receivedRequests(1);

    // This sync read the server before the capture reached it: its page lacks the item.
    const [before, after] = [h.server.hold(), h.server.hold()];
    h.server.answer(before.answer, after.answer);
    const syncsBefore = h.server.requests.length;
    const syncing = h.engine.sync();
    await h.server.receivedRequests(syncsBefore + 1);
    answer.release(writeAnswers.created(item));
    while ((await h.captures.all())[0]?.acceptedMs === null) {
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
    before.release(answers.page(lastPage({}, 'T2')));
    await syncing;
    await h.server.receivedRequests(syncsBefore + 2);

    expect(await states(h)).toEqual([{ kind: 'accepted', itemId: item.id }]);

    after.release(answers.page(lastPage({ items: [item] }, 'T3')));
    await h.engine.idle();
    expect(await h.captures.all()).toEqual([]);
  });

  test('each change is told to the screens', async () => {
    const h = await offline();
    h.writes.networkOff = false;
    const seen: string[][] = [];
    const reads: Promise<void>[] = [];
    h.engine.onApplied(() => {
      reads.push(states(h).then((all) => void seen.push(all.map((state) => state.kind))));
    });
    const answer = h.writes.hold();
    h.writes.answer(answer.answer);
    h.server.answer(answers.noAnswer());

    await h.engine.capture(aNote('Idée'));
    await h.writes.receivedRequests(1);
    await Promise.all(reads);
    expect(seen.at(-1)).toEqual(['sending']);

    answer.release(writeAnswers.problem(400));
    await h.engine.idle();
    await Promise.all(reads);
    expect(seen.at(-1)).toEqual(['refused']);
  });
});

describe('A capture is kept, or the sheet is told', () => {
  test('nothing is kept nor sent when the queue cannot be opened', async () => {
    const h = await setUp();
    const engine = createSyncEngine({
      openDb: async () => h.db,
      openQueue: async () => null,
      client: h.server.client,
      writeClient: h.writes.client,
      ...imageOptions(),
    });

    await expect(engine.capture(aNote('Idée'))).rejects.toThrow();

    expect(await engine.capturesToSend()).toEqual([]);
    expect(h.writes.requests).toEqual([]);
  });

  test('a photo that cannot be kept is still there for another try', async () => {
    const h = await offline();
    const draft = anImage();
    failCopies(true);
    await expect(h.engine.capture(draft)).rejects.toThrow();
    expect(cacheFiles()).toEqual(['ImagePicker/photo.png']);

    failCopies(false);
    await h.engine.capture(draft);
    expect(cacheFiles()).toEqual([expect.stringMatching(/^captures\//)]);
    expect(await h.captures.all()).toHaveLength(1);
  });

  test('a capture the queue refuses to write leaves no image, and keeps the photo', async () => {
    const h = onFaultyQueue(await offline());
    await h.engine.database();
    const draft = anImage(false, 'marker.png');
    h.faults.beforeWrite = h.fail;

    const failure = await h.engine.capture(draft).then(
      () => null,
      (error: unknown) => String(error),
    );

    expect(failure).not.toBeNull();
    expect(failure).not.toContain('marker');
    expect(cacheFiles()).toEqual(['ImagePicker/marker.png']);
    expect(h.writes.requests).toEqual([]);
  });
});

describe('A capture can be removed until it is sent', () => {
  test('a removed capture is never sent, and leaves no image', async () => {
    const h = await offline();
    await h.engine.capture(anImage());
    await h.engine.capture(aNote('Idée'));
    await h.engine.idle();
    const [image] = await h.engine.capturesToSend();

    expect(await h.engine.removeCapture(image?.clientId ?? '')).toBe(true);
    expect(await h.engine.removeCapture(image?.clientId ?? '')).toBe(false);

    expect(cacheFiles()).toEqual([]);
    await backOnline(h);
    expect(sent(h)).toEqual(['Idée']);
    expect(h.notices).toEqual([]);
  });

  test('a refused capture is removed for good', async () => {
    const h = await offline();
    await h.engine.capture(aNote('Idée'));
    h.writes.answer(writeAnswers.problem(400));
    await backOnline(h);

    expect(await h.engine.removeCapture((await only(h)).clientId)).toBe(true);

    expect(await h.engine.capturesToSend()).toEqual([]);
  });

  test('a capture being sent, then accepted, is not removed', async () => {
    const h = await offline();
    h.writes.networkOff = false;
    const answer = h.writes.hold();
    h.writes.answer(answer.answer);
    h.server.answer(answers.noAnswer());
    await h.engine.capture(aLink('https://example.com/a'));
    await h.writes.receivedRequests(1);
    const { clientId, state } = await only(h);

    expect(state).toEqual({ kind: 'sending' });
    expect(await h.engine.removeCapture(clientId)).toBe(false);
    answer.release(writeAnswers.created(anItem()));
    await h.engine.idle();

    expect((await only(h)).state.kind).toBe('accepted');
    expect(await h.engine.removeCapture(clientId)).toBe(false);
  });

  test('a capture is being sent from before its sending is recorded: no removal slips in', async () => {
    const h = await offline();
    await h.engine.capture(aNote('Idée'));
    await h.engine.idle();
    const { clientId } = await only(h);
    h.writes.networkOff = false;
    h.server.answer(answers.noAnswer());
    let release: () => void = () => undefined;
    const held = h.queueDb.write(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );

    // The removal waits its turn on the queue, ahead of the record of the sending (`begin`).
    const removal = h.engine.removeCapture(clientId);
    await new Promise((resolve) => setTimeout(resolve, 5));
    h.engine.requestReplay();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(h.writes.requests).toEqual([]);
    release();
    await held;

    expect(await removal).toBe(false);
    await h.engine.idle();
    expect(sent(h)).toEqual(['Idée']);
    expect((await states(h)).map((state) => state.kind)).toEqual(['accepted']);
  });
});

describe('A duplicate link is said once', () => {
  test('the first sending of a link answered 200 is a duplicate', async () => {
    const item = anItem();
    const h = await offline([item]);
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.ok(item), writeAnswers.ok(item));

    const first = await h.engine.capture(aLink('https://example.com/a', 'à tester', true));
    await h.engine.idle();
    const second = await h.engine.capture(aLink('https://example.com/a'));
    await h.engine.idle();

    const duplicate = { kind: 'duplicate', itemId: item.id };
    expect(h.notices).toEqual([
      { ...duplicate, clientId: first, withNote: true, isPrivate: true },
      { ...duplicate, clientId: second, withNote: false, isPrivate: false },
    ]);
  });

  test('a new link, a note nor an image is one', async () => {
    const h = await offline();
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.created(anItem()));
    h.writes.fallback = () => writeAnswers.ok(anItem());

    await h.engine.capture(aLink('https://example.com/a'));
    await h.engine.idle();
    await h.engine.capture(aNote('Idée'));
    await h.engine.capture(anImage());
    await h.engine.idle();

    expect(sent(h)).toHaveLength(3);
    expect(h.notices).toEqual([]);
  });

  const KNOWN = '2026-11-20T10:00:00.123Z';
  const LATER = '2026-12-02T10:00:05.000Z';

  test('A duplicate captured without network is said too', async () => {
    const item = anItem({ created_at: KNOWN });
    const h = await offline([anItem(), item]);
    const clientId = await h.engine.capture(aLink('https://example.com/a'));
    h.writes.answer(writeAnswers.ok(item));

    await backOnline(h);
    h.engine.requestReplay();
    await h.engine.idle();

    expect(h.notices).toEqual([
      { kind: 'duplicate', clientId, itemId: item.id, withNote: false, isPrivate: false },
    ]);
  });

  test('A capture sent again is not called a duplicate', async () => {
    const h = await offline([anItem({ created_at: KNOWN })]);
    // What the first sending created, its answer lost.
    const created = anItem({ created_at: LATER });
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.noAnswer(), writeAnswers.ok(created));
    await h.engine.capture(aLink('https://example.com/a'));
    await h.engine.idle();
    // Synced meanwhile: what the copy knew is fixed at the capture.
    h.server.answer(answers.page(lastPage({ items: [created] }, 'T2')));
    await backOnline(h);

    expect(sent(h)).toHaveLength(2);
    expect(h.notices).toEqual([]);
  });

  test('a capture sent again from an empty copy, or answered without a date, says nothing', async () => {
    const h = await offline();
    await h.engine.capture(aLink('https://example.com/a'));
    h.writes.answer(writeAnswers.ok(anItem({ created_at: KNOWN })));
    await backOnline(h);

    const known = await offline([anItem({ created_at: KNOWN })]);
    await known.engine.capture(aLink('https://example.com/b'));
    known.writes.answer(writeAnswers.ok({ id: anItem().id, created_at: 'hier' }));
    await backOnline(known);

    expect([sent(h), sent(known)]).toEqual([['https://example.com/a'], ['https://example.com/b']]);
    expect([h.notices, known.notices]).toEqual([[], []]);
  });

  test('A capture cut by the end of the app is not called a duplicate', async () => {
    const first = await offline([anItem({ created_at: KNOWN })]);
    first.writes.networkOff = false;
    const lost = first.writes.hold();
    first.writes.answer(lost.answer);
    await first.engine.capture(aLink('https://example.com/a'));
    await first.writes.receivedRequests(1);
    // Killed while sending: its engine never hears of an answer.
    await first.db.close();
    await first.queueDb.close();

    const h = listening(await setUp(first.folder));
    h.writes.fallback = () => writeAnswers.ok(anItem({ created_at: LATER }));
    h.server.fallback = () => answers.page(lastPage({}, 'T3'));
    await h.engine.sync();
    await h.engine.idle();

    expect(sent(h)).toEqual(['https://example.com/a']);
    expect(h.notices).toEqual([]);
    lost.release(writeAnswers.noAnswer());
    await first.engine.idle();
  });
});

describe('What becomes of a capture is told by its capture id', () => {
  test('a capture answers its capture id, whatever its form', async () => {
    const h = await offline();
    const ids = [
      await h.engine.capture(aLink('https://example.com/a')),
      await h.engine.capture(aNote('Idée')),
      await h.engine.capture(anImage()),
    ];
    expect(ids).toEqual((await h.engine.capturesToSend()).map(({ clientId }) => clientId));
  });

  test('a capture accepted or refused is told settled, once', async () => {
    const h = await offline();
    h.writes.answer(writeAnswers.created(anItem()), writeAnswers.problem(400));
    const accepted = await h.engine.capture(aNote('Idée'));
    const refused = await h.engine.capture(aLink('https://example.com/a'));
    await h.engine.idle();
    expect(h.settled).toEqual([]);

    await backOnline(h);
    await backOnline(h);

    expect(h.settled).toEqual([
      { clientId: accepted, accepted: true },
      { clientId: refused, accepted: false },
    ]);
  });

  test('a duplicate is not told settled', async () => {
    const item = anItem();
    const h = await offline([item]);
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.ok(item));

    await h.engine.capture(aLink('https://example.com/a'));
    await h.engine.idle();

    expect(h.notices).toHaveLength(1);
    expect(h.settled).toEqual([]);
  });

  test.each([401, 408, 429, 500])(
    'an answer that stops the sending settles nothing: %d',
    async (status) => {
      const h = await offline();
      h.writes.networkOff = false;
      h.writes.answer(writeAnswers.problem(status));

      const clientId = await h.engine.capture(aNote('Idée'));
      await h.engine.idle();
      expect(sent(h)).toEqual(['Idée']);
      expect(h.settled).toEqual([]);

      await backOnline(h);
      expect(h.settled).toEqual([{ clientId, accepted: true }]);
    },
  );

  test('an answer that cannot be recorded settles nothing', async () => {
    const h = onFaultyQueue(await offline());
    h.writes.networkOff = false;
    h.writes.fallback = () => {
      h.faults.beforeWrite = h.fail;
      return writeAnswers.created(anItem());
    };

    await h.engine.capture(aNote('Idée'));
    await h.engine.idle();

    expect(sent(h)).toEqual(['Idée']);
    expect(h.settled).toEqual([]);
    expect(await states(h)).toEqual([{ kind: 'waiting' }]);
  });
});

describe('The capture logs nothing', () => {
  test('A capture leaves no trace in the logs', async () => {
    const printed = captureConsole();
    const h = await offline();
    await h.engine.capture(aNote('marker-note', true));
    await h.engine.capture(aLink('https://marker.example/a'));
    await h.engine.capture(anImage(false, 'marker.png'));
    await h.engine.idle();
    const ids = (await h.engine.capturesToSend()).map((capture) => capture.clientId);
    h.writes.networkOff = false;
    h.writes.answer(writeAnswers.problem(500));
    h.writes.fallback = () => writeAnswers.problem(400, 'about:blank', 'marker-detail');

    for (let run = 0; run < 2; run++) {
      h.engine.requestReplay();
      await h.engine.idle();
    }

    expect(sent(h)).toEqual(['marker-note', 'marker-note', 'https://marker.example/a', 'image']);
    const output = printed();
    for (const marker of ['marker', ...ids, TEST_TOKEN]) {
      expect(output).not.toContain(marker);
    }
  });
});
