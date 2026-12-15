import { join } from 'node:path';

import { TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { QUEUE_FILE, tearDown, tempFolder } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { copyFingerprint } from '@/features/offline/schema';
import { openNodeCacheDb } from '@/features/offline/testing/nodeCacheDb';

import { CaptureQueue } from './CaptureQueue';
import { openQueue } from './queueSchema';

const opened: CacheDb[] = [];
afterEach(async () => {
  for (const db of opened.splice(0)) {
    await db.close();
  }
  await tearDown();
});

async function newQueue(): Promise<CaptureQueue> {
  const db = openNodeCacheDb(join(tempFolder(), QUEUE_FILE));
  opened.push(db);
  await openQueue(db, copyFingerprint(TEST_SERVER_URL, TEST_TOKEN));
  return new CaptureQueue(db);
}

const NOT_SENDING = () => false;

/** Adds a note captured at `ms`; answers its id. */
async function addNote(queue: CaptureQueue, note: string, ms: number): Promise<string> {
  const clientId = await queue.newId(ms);
  const body = { note, is_private: false, client_id: clientId, source: 'manual' as const };
  await queue.add({ clientId, kind: 'note', body }, { capturedMs: ms, knownMs: null });
  return clientId;
}

async function addImage(queue: CaptureQueue, ms: number): Promise<string> {
  const clientId = await queue.newId(ms);
  const body = { is_private: true, client_id: clientId, source: 'manual' as const };
  await queue.add(
    { clientId, kind: 'image', body, format: 'heic', size: 2_500_000 },
    { capturedMs: ms, knownMs: 5 },
  );
  return clientId;
}

describe('A capture is queued with its capture id', () => {
  test('Two captures of the same millisecond have two ids', async () => {
    const queue = await newQueue();
    const ms = Date.parse('2026-12-02T10:00:00Z');

    const [first, second] = [await addNote(queue, 'Un', ms), await addNote(queue, 'Deux', ms)];

    expect(first).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/);
    expect(second).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/);
    expect(second.slice(0, 10)).toBe(first.slice(0, 10));
    expect(second).not.toBe(first);
  });
});

describe('CaptureQueue', () => {
  test('gives the captures back in the order they were made, as they are sent', async () => {
    const queue = await newQueue();
    const note = await addNote(queue, 'Idée', 10);
    const image = await addImage(queue, 20);

    const waiting = {
      attempted: false,
      knownMs: null,
      acceptedMs: null,
      itemId: null,
      refusal: null,
    };
    expect(await queue.all()).toEqual([
      {
        ...waiting,
        seq: 1,
        clientId: note,
        capturedMs: 10,
        kind: 'note',
        body: { note: 'Idée', is_private: false, client_id: note, source: 'manual' },
      },
      {
        ...waiting,
        knownMs: 5,
        seq: 2,
        clientId: image,
        capturedMs: 20,
        kind: 'image',
        body: { is_private: true, client_id: image, source: 'manual' },
        format: 'heic',
        size: 2_500_000,
      },
    ]);
  });

  test('next gives the captures still to send, after a given one', async () => {
    const queue = await newQueue();
    const ids = [];
    for (const note of ['Acceptée', 'Refusée', 'Attend', 'Attend aussi']) {
      ids.push(await addNote(queue, note, 1));
    }
    await queue.accept(1, 10, '01JB8Z6Q4M1X2Y3Z4A00000001');
    await queue.refuse(2, 400, "La note n'est pas valide.");

    expect((await queue.next(0))?.clientId).toBe(ids[2]);
    expect((await queue.next(3))?.clientId).toBe(ids[3]);
    expect(await queue.next(4)).toBeNull();
    expect((await queue.all()).map((c) => [c.acceptedMs, c.itemId, c.refusal])).toEqual([
      [10, '01JB8Z6Q4M1X2Y3Z4A00000001', null],
      [null, null, { status: 400, detail: "La note n'est pas valide." }],
      [null, null, null],
      [null, null, null],
    ]);
  });

  test('begin says once that a sending is the first one, and nothing of a removed capture', async () => {
    const queue = await newQueue();
    const id = await addNote(queue, 'Idée', 1);

    expect(await queue.begin(1)).toEqual({ first: true });
    expect(await queue.begin(1)).toEqual({ first: false });
    await queue.remove(id, NOT_SENDING);
    expect(await queue.begin(1)).toBeNull();
  });

  test('remove takes a waiting or a refused capture away, never a sent nor an accepted one', async () => {
    const queue = await newQueue();
    const waiting = await addNote(queue, 'Attend', 1);
    const refused = await addNote(queue, 'Refusée', 2);
    const sending = await addNote(queue, 'Part', 3);
    const accepted = await addNote(queue, 'Acceptée', 4);
    await queue.refuse(2, 413, null);
    await queue.accept(4, 10, null);

    expect((await queue.remove(waiting, NOT_SENDING))?.clientId).toBe(waiting);
    expect((await queue.remove(refused, NOT_SENDING))?.clientId).toBe(refused);
    expect(await queue.remove(sending, () => true)).toBeNull();
    expect(await queue.remove(accepted, NOT_SENDING)).toBeNull();
    expect(await queue.remove(waiting, NOT_SENDING)).toBeNull();

    expect((await queue.all()).map((c) => c.clientId)).toEqual([sending, accepted]);
  });

  test('dropAccepted drops the captures accepted before a date only', async () => {
    const queue = await newQueue();
    for (const note of ['Un', 'Deux', 'Trois']) {
      await addNote(queue, note, 1);
    }
    await queue.accept(1, 10, null);
    await queue.accept(2, 20, null);

    expect(await queue.dropAccepted(10)).toBe(false);
    expect(await queue.dropAccepted(20)).toBe(true);

    expect((await queue.all()).map((c) => c.seq)).toEqual([2, 3]);
  });

  test('drop says whether the capture was still there', async () => {
    const queue = await newQueue();
    await addImage(queue, 1);

    expect(await queue.drop(1)).toBe(true);
    expect(await queue.drop(1)).toBe(false);
  });
});
