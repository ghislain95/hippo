// The swipe settings in the copy (offline-cache; edition-redesign design D13, RG-134;
// reading-gestures design D4, RG-135): the real engine on node:sqlite, the setting of the edition
// answered by `h.server.gestures`, the one of « À lire » by `h.server.itemGestures`.
import { anItem, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  syncLast,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { asVersion7 } from '@/features/offline/__fixtures__/olderCopy';
import {
  DEFAULT_GESTURES,
  heldGestures,
  type EditionGestures,
  type ItemGestures,
} from '@/features/offline/gestures';
import { listItems } from '@/features/offline/queries';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';
import { readSyncState } from '@/features/offline/sync';

afterEach(tearDown);

async function morning(folder?: string, token?: string): Promise<Harness> {
  const h = await setUp(folder, token);
  h.clock.ms = Date.parse('2026-12-16T07:00:00+01:00');
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  return h;
}

async function syncAll(h: Harness): Promise<void> {
  await h.engine.sync();
  await h.engine.idle();
}

/** A copy that holds `gestures` for the edition, as a sync brought it. */
async function holding(gestures: EditionGestures): Promise<Harness> {
  const h = await morning();
  h.server.gestures.kept = gestures;
  await syncAll(h);
  return h;
}

/** A copy that holds `gestures` for « À lire », as a sync brought it. */
async function holdingItem(gestures: ItemGestures): Promise<Harness> {
  const h = await morning();
  h.server.itemGestures.kept = gestures;
  await syncAll(h);
  return h;
}

describe('The copy holds the swipe setting', () => {
  test('The setting chosen on the other iPhone arrives', async () => {
    const h = await morning();
    expect(await heldGestures(h.db, 'edition')).toEqual(DEFAULT_GESTURES.edition);
    h.server.gestures.kept = { right: 'keep', left: 'none' };
    let told = 0;
    h.engine.onApplied(() => {
      told += 1;
    });

    await syncAll(h);

    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'keep', left: 'none' });
    expect(told).toBeGreaterThan(1);
  });

  test('Without network the last setting is kept', async () => {
    const first = await holding({ right: 'follow', left: 'dismiss' });
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.fallback = () => answers.noAnswer();
    h.server.gestures.answer(answers.noAnswer());
    await syncAll(h);

    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'follow', left: 'dismiss' });
  });

  test('Another token loses the setting', async () => {
    const first = await holding({ right: 'follow', left: 'none' });
    await closeApp(first);

    const h = await morning(first.folder, 'token-b-0123456789abcdef0123456789');
    await h.engine.database();

    expect(await heldGestures(h.db, 'edition')).toEqual(DEFAULT_GESTURES.edition);
  });

  test('a server that fails, or older than the setting, keeps the one held', async () => {
    const h = await holding({ right: 'none', left: 'keep' });

    h.server.gestures.answer(answers.status(500), answers.json({ right: 'swipe', left: 'none' }));
    await syncAll(h);
    await syncAll(h);
    h.server.gestures.kept = null;
    await syncAll(h);

    expect(h.server.gestures.requests).toHaveLength(4);
    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'none', left: 'keep' });
  });

  test('a refused token asks nothing', async () => {
    const h = await morning();
    h.server.gestures.kept = { right: 'keep', left: 'none' };
    h.server.itemGestures.kept = { right: 'pin', left: 'none' };
    h.server.answer(answers.status(401));

    await syncAll(h);

    expect(h.server.gestures.requests).toEqual([]);
    expect(h.server.itemGestures.requests).toEqual([]);
    expect(await heldGestures(h.db, 'edition')).toEqual(DEFAULT_GESTURES.edition);
    expect(await heldGestures(h.db, 'item')).toEqual(DEFAULT_GESTURES.item);
  });

  test('the follows that fail do not keep the setting from being asked', async () => {
    const h = await morning();
    h.server.follows.answer('list', answers.noAnswer());
    h.server.gestures.kept = { right: 'dismiss', left: 'read' };

    await syncAll(h);

    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'dismiss', left: 'read' });
  });

  test('a setting read before Réglages changed it does not write over the change', async () => {
    const h = await morning();
    const held = h.server.hold();
    h.server.gestures.answer(held.answer);

    const syncing = syncAll(h);
    await h.server.gestures.receivedRequests(1);
    await h.engine.keepGestures('edition', { right: 'keep', left: 'dismiss' });
    held.release(answers.json({ right: 'read', left: 'dismiss' }));
    await syncing;

    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'keep', left: 'dismiss' });
  });

  test('a setting read after Réglages changed it is stored', async () => {
    const h = await morning();
    await h.engine.keepGestures('edition', { right: 'keep', left: 'dismiss' });
    h.server.gestures.kept = { right: 'follow', left: 'none' };

    await syncAll(h);

    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'follow', left: 'none' });
  });

  test('a full resync keeps the setting', async () => {
    const h = await holding({ right: 'follow', left: 'none' });
    h.server.gestures.answer(answers.noAnswer());
    h.server.answer(answers.expired(), answers.page(lastPage({ items: [anItem()] }, 'T2')));

    await syncAll(h);

    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'follow', left: 'none' });
  });
});

describe('The copy holds the swipe setting of « À lire »', () => {
  test('The setting of « À lire » chosen on the other iPhone arrives', async () => {
    const h = await morning();
    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'read', left: 'pin' });
    h.server.itemGestures.kept = { right: 'annotate', left: 'none' };
    let told = 0;
    h.engine.onApplied(() => {
      told += 1;
    });

    await syncAll(h);

    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'annotate', left: 'none' });
    expect(await heldGestures(h.db, 'edition')).toEqual(DEFAULT_GESTURES.edition);
    expect(h.server.itemGestures.requests.map(({ path }) => path)).toEqual(['/api/item-gestures']);
    expect(told).toBeGreaterThan(1);
  });

  test('Without network the last setting of « À lire » is kept', async () => {
    const first = await holdingItem({ right: 'pin', left: 'read' });
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.fallback = () => answers.noAnswer();
    h.server.gestures.answer(answers.noAnswer());
    h.server.itemGestures.answer(answers.noAnswer());
    await syncAll(h);

    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'pin', left: 'read' });
  });

  test('A failure of the setting of the edition does not keep the other from arriving', async () => {
    const h = await morning();
    h.server.gestures.answer(answers.status(500));
    h.server.itemGestures.kept = { right: 'correct', left: 'pin' };

    await syncAll(h);

    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'correct', left: 'pin' });
    expect(await heldGestures(h.db, 'edition')).toEqual(DEFAULT_GESTURES.edition);
  });

  test('the setting of the edition without answer does not keep the other from arriving', async () => {
    const h = await morning();
    h.server.gestures.answer(answers.noAnswer());
    h.server.itemGestures.kept = { right: 'none', left: 'annotate' };

    await syncAll(h);

    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'none', left: 'annotate' });
  });

  test('A server without the setting of « À lire » leaves the defaults', async () => {
    const h = await morning();
    h.server.gestures.kept = { right: 'keep', left: 'follow' };

    await syncAll(h);

    expect(h.engine.getState().kind).toBe('upToDate');
    expect(h.server.itemGestures.requests).toHaveLength(1);
    expect(await heldGestures(h.db, 'item')).toEqual(DEFAULT_GESTURES.item);
    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'keep', left: 'follow' });
  });

  test('an answer of « À lire » out of the contract keeps the one held', async () => {
    const h = await holdingItem({ right: 'annotate', left: 'pin' });

    // An action of the edition is not one of « À lire ».
    h.server.itemGestures.answer(answers.json({ right: 'dismiss', left: 'pin' }));
    await syncAll(h);

    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'annotate', left: 'pin' });
  });

  test('A read older than a change of « À lire » does not overwrite it', async () => {
    const h = await morning();
    const held = h.server.hold();
    h.server.itemGestures.answer(held.answer);

    const syncing = syncAll(h);
    await h.server.itemGestures.receivedRequests(1);
    await h.engine.keepGestures('item', { right: 'none', left: 'pin' });
    held.release(answers.json({ right: 'read', left: 'pin' }));
    await syncing;

    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'none', left: 'pin' });
  });

  test('a change of the edition does not hold back a read of « À lire »', async () => {
    const h = await morning();
    const held = h.server.hold();
    h.server.itemGestures.answer(held.answer);

    const syncing = syncAll(h);
    await h.server.itemGestures.receivedRequests(1);
    await h.engine.keepGestures('edition', { right: 'keep', left: 'dismiss' });
    held.release(answers.json({ right: 'correct', left: 'annotate' }));
    await syncing;

    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'correct', left: 'annotate' });
    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'keep', left: 'dismiss' });
  });

  test('Another token loses the setting of « À lire »', async () => {
    const first = await holdingItem({ right: 'annotate', left: 'none' });
    await closeApp(first);

    const h = await morning(first.folder, 'token-b-0123456789abcdef0123456789');
    await h.engine.database();

    expect(await heldGestures(h.db, 'item')).toEqual(DEFAULT_GESTURES.item);
  });

  test('a full resync keeps the setting of « À lire »', async () => {
    const h = await holdingItem({ right: 'correct', left: 'none' });
    h.server.itemGestures.answer(answers.noAnswer());
    h.server.answer(answers.expired(), answers.page(lastPage({ items: [anItem()] }, 'T2')));

    await syncAll(h);

    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'correct', left: 'none' });
  });
});

describe('An older copy keeps the swipe setting of the edition it holds', () => {
  test('A copy of the former version keeps its setting of the edition', async () => {
    const item = anItem();
    const first = await morning();
    first.server.gestures.kept = { right: 'follow', left: 'dismiss' };
    await syncLast(first, { items: [item] }, 'T1');
    await first.engine.idle();
    expect(await heldGestures(first.db, 'edition')).toEqual({ right: 'follow', left: 'dismiss' });
    await asVersion7(first.db);
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.fallback = () => answers.noAnswer();
    h.server.gestures.answer(answers.noAnswer());
    h.server.itemGestures.answer(answers.noAnswer());
    await syncAll(h);

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'follow', left: 'dismiss' });
    expect(await heldGestures(h.db, 'item')).toEqual(DEFAULT_GESTURES.item);
    expect((await listItems(h.db)).map(({ summary }) => summary.id)).toEqual([item.id]);
    expect((await readSyncState(h.db)).syncToken).toBe('T1');
  });

  test('a copy of the former version without a setting holds the defaults', async () => {
    const first = await morning();
    await syncLast(first, { items: [anItem()] }, 'T1');
    await asVersion7(first.db);
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.fallback = () => answers.noAnswer();
    h.server.gestures.answer(answers.noAnswer());
    h.server.itemGestures.answer(answers.noAnswer());
    await syncAll(h);

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(await heldGestures(h.db, 'edition')).toEqual(DEFAULT_GESTURES.edition);
    expect(await heldGestures(h.db, 'item')).toEqual(DEFAULT_GESTURES.item);
  });
});
