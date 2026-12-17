// The shopping list in the copy and its changes in the queue (offline-writes, shopping-list design
// D2, D3): the real engine on node:sqlite, the list asked to `h.server.shopping`, the changes
// received by FakeWrites.
import cases from '../../../../backend/internal/store/testdata/shopping-changes.json';

import {
  anEdition,
  anItem,
  aShoppingLine,
  lastPage,
  type ShoppingLine,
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
import { asVersion4 } from '@/features/offline/__fixtures__/olderCopy';
import { createQueueVersion3 } from '@/features/offline/__fixtures__/olderQueue';
import { heldEditions } from '@/features/offline/editions';
import { createItemWrites } from '@/features/offline/itemWrites';
import { getItem } from '@/features/offline/queries';
import { CaptureQueue } from '@/features/offline/queue/CaptureQueue';
import { EditionReads } from '@/features/offline/queue/EditionReads';
import { WriteQueue } from '@/features/offline/queue/WriteQueue';
import type { Refusal } from '@/features/offline/replay';
import { refusalAlert } from '@/features/offline/ReplayRefusals';
import { copyFingerprint } from '@/features/offline/schema';
import {
  applyChanges,
  changesOf,
  heldShoppingList,
  type ShoppingChange,
  type ShoppingGesture,
} from '@/features/offline/shopping';
import { writeAnswers } from '@/testing/fakeWrites';

afterEach(tearDown);

const CHANGES = '/api/shopping-list/changes';
const OTHER_TOKEN = 'token-b-0123456789abcdef0123456789';
const spinach = aShoppingLine('épinards');
const coconut = aShoppingLine('lait de coco');
const ticked = (line: ShoppingLine): ShoppingLine => ({ ...line, ticked: true });
const tick = (...lines: ShoppingLine[]): ShoppingGesture => ({
  kind: 'tick',
  ids: lines.map(({ id }) => id),
  ticked: true,
});

async function opened(folder?: string, token?: string): Promise<Harness> {
  const h = await setUp(folder, token);
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  return h;
}

/** The app whose copy holds `lines`, the requests that brought them forgotten. */
async function holding(lines: ShoppingLine[], folder?: string): Promise<Harness> {
  const h = await opened(folder);
  h.server.shopping.kept = lines;
  await syncAll(h);
  h.server.requests.length = 0;
  return h;
}

async function syncAll(h: Harness): Promise<void> {
  await h.engine.sync();
  await h.engine.idle();
}

const list = (lines: ShoppingLine[]) => writeAnswers.ok({ lines });
/** The names shown, the ticked ones marked. */
const shown = async (h: Harness) =>
  (await h.engine.shoppingList()).lines.map((line) => `${line.ticked ? '✓ ' : ''}${line.name}`);
const waiting = async (h: Harness) => (await h.engine.shoppingList()).waiting;
/** The changes of each request received, in order. */
const received = (h: Harness) =>
  h.writes.requests
    .filter(({ path }) => path === CHANGES)
    .map(({ body }) => (body as { changes: ShoppingChange[] }).changes);

/** The network is back and the replay asked. */
async function replay(h: Harness): Promise<void> {
  await h.engine.idle();
  h.writes.networkOff = false;
  h.engine.requestReplay();
  await h.engine.idle();
}

describe('The app and the server apply a change alike', () => {
  test.each(cases.map((shared) => [shared.name, shared] as const))(
    '%s',
    (_name, { list: held, changes, expected }) => {
      expect(applyChanges(held, changes)).toEqual(expected);
    },
  );
});

describe('The changes of the shopping list are queued and shown at once', () => {
  test('The list is changed without network', async () => {
    const first = await holding([spinach, coconut]);
    first.writes.networkOff = true;
    let told = 0;
    first.engine.onApplied(() => (told += 1));
    await first.engine.changeShoppingList([tick(spinach)]);
    expect(told).toBe(1);
    await first.engine.changeShoppingList([{ kind: 'addLine', name: ' café\n' }]);
    await closeApp(first);

    const h = await opened(first.folder);
    expect(await shown(h)).toEqual(['✓ épinards', 'lait de coco', 'café']);
    expect(await waiting(h)).toBe(2);
    h.writes.answer(list([ticked(spinach), coconut, aShoppingLine('café')]));
    h.engine.requestReplay();
    await h.engine.idle();

    expect(received(h)).toEqual([
      [
        { id: expect.any(String), tick: { ids: [spinach.id], ticked: true } },
        { id: expect.any(String), add_line: { id: expect.any(String), name: 'café' } },
      ],
    ]);
    expect(new Set(received(h)[0]?.map(({ id }) => id)).size).toBe(2);
    expect(await shown(h)).toEqual(['✓ épinards', 'lait de coco', 'café']);
    expect(await waiting(h)).toBe(0);
  });

  test('The answer brings what the other iPhone did', async () => {
    const h = await holding([spinach, coconut]);
    h.writes.answer(list([ticked(spinach), ticked(coconut)]));

    await h.engine.changeShoppingList([tick(spinach)]);
    await h.engine.idle();

    expect(await shown(h)).toEqual(['✓ épinards', '✓ lait de coco']);
    expect(h.server.requests).toEqual([]);
  });

  test('more than 100 changes leave 100 at a time, before the writes of the items', async () => {
    const h = await holding([]);
    const item = anItem();
    await syncLast(h, { items: [item] }, 'T1');
    h.writes.networkOff = true;
    await createItemWrites(h.engine).setPinned(item.id, true);
    const names = Array.from({ length: 101 }, (_, at) => `ligne ${at}`);
    for (const name of names) {
      await h.engine.changeShoppingList([{ kind: 'addLine', name }]);
    }
    h.writes.fallback = () => list([]);

    await replay(h);

    expect(h.writes.requests.map(({ path }) => path)).toEqual([
      CHANGES,
      CHANGES,
      `/api/items/${item.id}`,
    ]);
    expect(received(h).map((changes) => changes.length)).toEqual([100, 1]);
    expect(
      received(h)
        .flat()
        .map(({ add_line: added }) => added?.name),
    ).toEqual(names);
  });

  test('a change queued while a request is under way is kept, and leaves next', async () => {
    const h = await holding([spinach, coconut]);
    const held = h.writes.hold();
    h.writes.answer(held.answer, list([ticked(spinach), ticked(coconut)]));
    await h.engine.changeShoppingList([tick(spinach)]);
    await h.writes.receivedRequests(1);

    await h.engine.changeShoppingList([tick(coconut)]);
    held.release(list([ticked(spinach), coconut]));
    await h.engine.idle();

    expect(received(h)).toHaveLength(2);
    expect(await shown(h)).toEqual(['✓ épinards', '✓ lait de coco']);
    expect(await waiting(h)).toBe(0);
  });
});

describe('Nothing is lost between the copy and the queue', () => {
  test('an app killed before its queue is emptied sends the same changes again', async () => {
    const first = await holding([spinach, coconut]);
    first.writes.answer(list([ticked(spinach), coconut]));
    const write = first.queueDb.write;
    const cut = () => {
      first.queueDb.write = () => Promise.reject(new Error('killed'));
    };
    await first.engine.changeShoppingList([tick(spinach), { kind: 'addLine', name: 'café' }]);
    cut();
    await first.engine.idle();
    first.queueDb.write = write;
    expect(await heldShoppingList(first.db)).toEqual({ lines: [ticked(spinach), coconut] });
    await closeApp(first);

    const h = await opened(first.folder);
    expect(await shown(h)).toEqual(['✓ épinards', 'lait de coco', 'café']);
    h.writes.answer(list([ticked(spinach), coconut, aShoppingLine('café')]));
    h.engine.requestReplay();
    await h.engine.idle();

    expect(received(h)).toEqual(received(first));
    expect(await waiting(h)).toBe(0);
    expect(await shown(h)).toEqual(['✓ épinards', 'lait de coco', 'café']);
  });

  test('a change that leaves while the list is read is still shown', async () => {
    const h = await holding([spinach]);
    h.writes.networkOff = true;
    await h.engine.changeShoppingList([tick(spinach)]);
    await h.engine.idle();
    h.writes.answer(list([ticked(spinach)]));
    // Accepted between the two reads, whichever comes first.
    let reads = 0;
    const between = async <T>(read: Promise<T>): Promise<T> => {
      const answer = await read;
      reads += 1;
      if (reads === 1) {
        await replay(h);
      }
      return answer;
    };
    const { first } = h.db;
    const { all } = h.queueDb;
    h.db.first = (sql, params) => between(first.call(h.db, sql, params)) as never;
    h.queueDb.all = (sql, params) => between(all.call(h.queueDb, sql, params)) as never;

    expect(await shown(h)).toEqual(['✓ épinards']);
    expect(received(h)).toHaveLength(1);
  });
});

describe('A gesture stays within the contract', () => {
  const queued = async (...gestures: ShoppingGesture[]) => {
    let last = 0;
    return changesOf(gestures, async () => `id-${(last += 1)}`);
  };

  test('a long name, title and quantity are cut, and a new line gets its id', async () => {
    const long = '🍋'.repeat(600);

    const [change] = await queued({
      kind: 'putRecipe',
      itemId: 'R',
      title: ` ${long}`,
      portions: 4,
      lines: [
        { id: null, name: long, quantity: long, factor: 1 },
        { id: 'kept', name: ' sel ', quantity: ' ', factor: 1.5 },
      ],
    });

    expect(change?.put_recipe).toEqual({
      item_id: 'R',
      title: '🍋'.repeat(500),
      portions: 4,
      lines: [
        {
          id: expect.stringMatching(/^id-/),
          name: '🍋'.repeat(500),
          quantity: '🍋'.repeat(200),
          factor: 1,
        },
        { id: 'kept', name: 'sel', quantity: null, factor: 1.5 },
      ],
    });
  });

  test('more than 500 ids make several changes, and none makes no change', async () => {
    const ids = Array.from({ length: 501 }, (_, at) => `line-${at}`);

    const changes = await queued({ kind: 'remove', ids }, { kind: 'tick', ids: [], ticked: true });

    expect(changes.map(({ remove }) => remove?.ids.length)).toEqual([500, 1]);
    expect(new Set(changes.map(({ id }) => id)).size).toBe(2);
  });
});

describe('The shopping list is read after each sync', () => {
  test('A slow answer does not bring back an older list', async () => {
    const h = await holding([spinach, coconut]);
    const slow = h.server.hold();
    h.server.shopping.answer(slow.answer);
    await h.engine.sync();
    await h.server.shopping.receivedRequests(2);
    h.writes.answer(list([ticked(spinach), coconut]));
    await h.engine.changeShoppingList([tick(spinach)]);
    await h.writes.receivedRequests(1);
    while ((await waiting(h)) > 0) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }

    slow.release(answers.json({ lines: [spinach, coconut] }));
    await h.engine.idle();

    expect(await shown(h)).toEqual(['✓ épinards', 'lait de coco']);
  });

  test('A failed reading leaves the library up to date', async () => {
    const h = await holding([spinach]);
    h.clock.ms = Date.parse('2026-12-16T07:00:00+01:00');
    h.server.shopping.answer(answers.status(500));
    h.server.editions.kept = [anEdition('2026-12-16')];

    await syncAll(h);

    expect(h.engine.getState().kind).toBe('upToDate');
    expect(h.server.shopping.requests).toHaveLength(2);
    expect(await shown(h)).toEqual(['épinards']);
    expect(await heldEditions(h.db)).toHaveLength(1);
  });

  test.each([
    ['failed on', answers.status(500), 2],
    ['could not be reached for', answers.status(503), 1],
    ['gave no answer to', answers.noAnswer(), 1],
    ['refused the token of', answers.status(401), 1],
  ])('a sync the server %s', async (_name, answer, times) => {
    const h = await holding([spinach]);
    h.server.answer(answer);

    await syncAll(h);

    expect(h.server.shopping.requests).toHaveLength(times);
  });

  test.each([
    ['a body that is not JSON', answers.text('<html></html>')],
    ['a body out of the contract', answers.json({ lines: [{ id: 1 }] })],
    ['no answer', answers.noAnswer()],
  ])('%s changes nothing', async (_name, answer) => {
    const h = await holding([spinach]);
    h.server.shopping.answer(answer);

    await syncAll(h);

    expect(await shown(h)).toEqual(['épinards']);
  });

  test('a list that never arrives does not hold back the editions', async () => {
    const h = await holding([spinach]);
    h.clock.ms = Date.parse('2026-12-16T07:00:00+01:00');
    h.server.shopping.answer(answers.never());
    h.server.editions.kept = [anEdition('2026-12-16')];

    await h.engine.sync();
    await h.server.editions.receivedRequests(3);

    h.engine.cancel();
    await h.engine.idle();
    expect(h.server.shopping.requests.at(-1)?.aborted).toBe(true);
  });

  test('the same list again tells no screen, another one does', async () => {
    const h = await holding([spinach]);
    let told = 0;
    h.engine.onApplied(() => (told += 1));

    await syncAll(h);
    expect(told).toBe(0);
    h.server.shopping.kept = [coconut];
    await syncAll(h);

    expect(told).toBe(1);
    expect(await shown(h)).toEqual(['lait de coco']);
  });

  test('a list is received, then empty', async () => {
    const h = await opened();
    expect(await h.engine.shoppingList()).toMatchObject({ received: false, lines: [] });
    h.server.shopping.kept = [];

    await syncAll(h);

    expect(await h.engine.shoppingList()).toMatchObject({ received: true, lines: [] });
  });
});

describe('A change of the list never blocks the rest of the queue', () => {
  test.each([400, 413])(
    'One refused change is dropped and said once: answered %d',
    async (status) => {
      const said: Refusal[][] = [];
      const h = await holding([spinach, coconut]);
      h.engine.onRefusals((refusals) => said.push(refusals));
      h.writes.networkOff = true;
      for (const gesture of [
        tick(spinach),
        tick(coconut),
        { kind: 'addLine', name: 'café' } as const,
      ]) {
        await h.engine.changeShoppingList([gesture]);
      }
      h.writes.answer(
        writeAnswers.problem(status),
        list([ticked(spinach), coconut]),
        writeAnswers.problem(400),
        list([ticked(spinach), coconut, aShoppingLine('café')]),
      );

      await replay(h);
      await replay(h);

      expect(received(h).map((changes) => changes.length)).toEqual([3, 1, 1, 1]);
      expect(await shown(h)).toEqual(['✓ épinards', 'lait de coco', 'café']);
      expect(await waiting(h)).toBe(0);
      expect(said).toHaveLength(1);
      expect(refusalAlert(said[0] ?? []).message).toBe(
        "Un changement de la liste de courses n'a pas pu être appliqué.",
      );
    },
  );

  test('after a refused set, the next one is whole again', async () => {
    const h = await holding([]);
    h.writes.networkOff = true;
    for (let at = 0; at < 102; at += 1) {
      await h.engine.changeShoppingList([{ kind: 'addLine', name: `ligne ${at}` }]);
    }
    h.writes.answer(writeAnswers.problem(400));
    h.writes.fallback = () => list([]);

    await replay(h);

    expect(received(h).map((changes) => changes.length)).toEqual([100, ...Array(100).fill(1), 2]);
  });

  test.each([
    ['404', writeAnswers.problem(404)],
    ['408', writeAnswers.problem(408)],
    ['429', writeAnswers.problem(429)],
    ['500', writeAnswers.problem(500)],
    ['a body that is not JSON', writeAnswers.text(200, '<html></html>')],
    ['a body out of the contract', writeAnswers.ok({})],
  ])('A server without the list keeps its changes: %s', async (_name, answer) => {
    const h = await holding([spinach]);
    const item = anItem();
    await syncLast(h, { items: [item] }, 'T1');
    const said: Refusal[][] = [];
    h.engine.onRefusals((refusals) => said.push(refusals));
    h.writes.networkOff = true;
    await h.engine.changeShoppingList([tick(spinach)]);
    await createItemWrites(h.engine).setPinned(item.id, true);
    // The sync after the pin brings one more replay.
    h.writes.answer(answer, writeAnswers.ok({}), answer);

    await replay(h);

    expect(h.writes.requests.map(({ path }) => path)).toEqual([
      CHANGES,
      `/api/items/${item.id}`,
      CHANGES,
    ]);
    expect(await h.queue.pending()).toEqual([]);
    expect(await shown(h)).toEqual(['✓ épinards']);
    expect(await waiting(h)).toBe(1);
    expect(said).toEqual([]);
  });

  test.each([
    ['a refused token', writeAnswers.problem(401)],
    ['no answer', writeAnswers.noAnswer()],
  ])('%s stops the replay, everything kept', async (_name, answer) => {
    const h = await holding([spinach]);
    const item = anItem();
    await syncLast(h, { items: [item] }, 'T1');
    h.writes.networkOff = true;
    await h.engine.changeShoppingList([tick(spinach)]);
    await createItemWrites(h.engine).setPinned(item.id, true);
    h.writes.answer(answer);

    await replay(h);

    expect(h.writes.requests).toHaveLength(1);
    expect(await h.queue.pending()).toHaveLength(1);
    expect(await waiting(h)).toBe(1);
  });
});

describe('The shopping list follows the life of the copy and of the queue', () => {
  /** The app holding épinards, its tick waiting. */
  async function withPendingTick(): Promise<Harness> {
    const h = await holding([spinach]);
    h.writes.networkOff = true;
    await h.engine.changeShoppingList([tick(spinach)]);
    await h.engine.idle();
    return h;
  }

  test('A full sync leaves the list', async () => {
    const h = await withPendingTick();
    const item = anItem();
    h.server.shopping.answer(answers.status(500));
    h.server.answer(answers.expired(), answers.page(lastPage({ items: [item] }, 'T2')));

    await syncAll(h);

    expect(await getItem(h.db, item.id)).not.toBeNull();
    expect(await shown(h)).toEqual(['✓ épinards']);
    expect(await waiting(h)).toBe(1);
  });

  test('Another token empties the list', async () => {
    const first = await withPendingTick();
    await closeApp(first);

    const h = await opened(first.folder, OTHER_TOKEN);

    expect(await h.engine.shoppingList()).toMatchObject({ received: false, lines: [], waiting: 0 });
    await syncAll(h);
    expect(h.writes.requests).toEqual([]);
  });

  test('An older queue learns the list and keeps what waits', async () => {
    const folder = tempFolder();
    const item = anItem();
    const older = await createQueueVersion3(folder, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));
    await new WriteQueue(older).setPinned(item.id, true, 1);
    await new EditionReads(older).add('2026-12-16', 1);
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
    await h.engine.changeShoppingList([{ kind: 'addLine', name: 'café' }]);

    expect(await h.queue.pending()).toHaveLength(1);
    expect(await h.editionReads.pending()).toEqual(['2026-12-16']);
    expect(await h.captures.all()).toHaveLength(1);
    expect(await shown(h)).toEqual(['café']);
  });

  test('a copy of the former version gains the list, its items kept', async () => {
    const first = await opened();
    const item = anItem();
    await syncLast(first, { items: [item] }, 'T1');
    await asVersion4(first.db);
    await closeApp(first);

    const h = await holding([spinach], first.folder);

    expect(await getItem(h.db, item.id)).not.toBeNull();
    expect(await shown(h)).toEqual(['épinards']);
  });
});

describe('What the list says of its recipes', () => {
  test('only the recipes the copy holds are told', async () => {
    const [held, gone] = [anItem(), anItem()];
    const h = await holding(
      [held, gone].map(({ id }) => aShoppingLine('oignon', { item_id: id, recipe_title: 'R' })),
    );
    await syncLast(h, { items: [held] }, 'T1');

    expect((await h.engine.shoppingList()).recipes).toEqual([held.id]);
  });
});
