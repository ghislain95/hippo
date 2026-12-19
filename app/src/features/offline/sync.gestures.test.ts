// The swipe setting in the copy (offline-cache, edition-redesign design D13, RG-134): the real
// engine on node:sqlite, the setting answered by `h.server.gestures`.
import { anItem, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { closeApp, setUp, tearDown, type Harness } from '@/features/offline/__fixtures__/harness';
import { DEFAULT_GESTURES, heldGestures, type EditionGestures } from '@/features/offline/gestures';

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

/** A copy that holds `gestures`, as a sync brought it. */
async function holding(gestures: EditionGestures): Promise<Harness> {
  const h = await morning();
  h.server.gestures.kept = gestures;
  await syncAll(h);
  return h;
}

describe('The copy holds the swipe setting', () => {
  test('The setting chosen on the other iPhone arrives', async () => {
    const h = await morning();
    expect(await heldGestures(h.db)).toEqual(DEFAULT_GESTURES);
    h.server.gestures.kept = { right: 'keep', left: 'none' };
    let told = 0;
    h.engine.onApplied(() => {
      told += 1;
    });

    await syncAll(h);

    expect(await heldGestures(h.db)).toEqual({ right: 'keep', left: 'none' });
    expect(told).toBeGreaterThan(1);
  });

  test('Without network the last setting is kept', async () => {
    const first = await holding({ right: 'follow', left: 'dismiss' });
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.fallback = () => answers.noAnswer();
    h.server.gestures.answer(answers.noAnswer());
    await syncAll(h);

    expect(await heldGestures(h.db)).toEqual({ right: 'follow', left: 'dismiss' });
  });

  test('Another token loses the setting', async () => {
    const first = await holding({ right: 'follow', left: 'none' });
    await closeApp(first);

    const h = await morning(first.folder, 'token-b-0123456789abcdef0123456789');
    await h.engine.database();

    expect(await heldGestures(h.db)).toEqual(DEFAULT_GESTURES);
  });

  test('a server that fails, or older than the setting, keeps the one held', async () => {
    const h = await holding({ right: 'none', left: 'keep' });

    h.server.gestures.answer(answers.status(500), answers.json({ right: 'swipe', left: 'none' }));
    await syncAll(h);
    await syncAll(h);
    h.server.gestures.kept = null;
    await syncAll(h);

    expect(h.server.gestures.requests).toHaveLength(4);
    expect(await heldGestures(h.db)).toEqual({ right: 'none', left: 'keep' });
  });

  test('a refused token asks nothing', async () => {
    const h = await morning();
    h.server.gestures.kept = { right: 'keep', left: 'none' };
    h.server.answer(answers.status(401));

    await syncAll(h);

    expect(h.server.gestures.requests).toEqual([]);
    expect(await heldGestures(h.db)).toEqual(DEFAULT_GESTURES);
  });

  test('the follows that fail do not keep the setting from being asked', async () => {
    const h = await morning();
    h.server.follows.answer('list', answers.noAnswer());
    h.server.gestures.kept = { right: 'dismiss', left: 'read' };

    await syncAll(h);

    expect(await heldGestures(h.db)).toEqual({ right: 'dismiss', left: 'read' });
  });

  test('a setting read before Réglages changed it does not write over the change', async () => {
    const h = await morning();
    const held = h.server.hold();
    h.server.gestures.answer(held.answer);

    const syncing = syncAll(h);
    await h.server.gestures.receivedRequests(1);
    await h.engine.keepGestures({ right: 'keep', left: 'dismiss' });
    held.release(answers.json({ right: 'read', left: 'dismiss' }));
    await syncing;

    expect(await heldGestures(h.db)).toEqual({ right: 'keep', left: 'dismiss' });
  });

  test('a setting read after Réglages changed it is stored', async () => {
    const h = await morning();
    await h.engine.keepGestures({ right: 'keep', left: 'dismiss' });
    h.server.gestures.kept = { right: 'follow', left: 'none' };

    await syncAll(h);

    expect(await heldGestures(h.db)).toEqual({ right: 'follow', left: 'none' });
  });

  test('a full resync keeps the setting', async () => {
    const h = await holding({ right: 'follow', left: 'none' });
    h.server.gestures.answer(answers.noAnswer());
    h.server.answer(answers.expired(), answers.page(lastPage({ items: [anItem()] }, 'T2')));

    await syncAll(h);

    expect(await heldGestures(h.db)).toEqual({ right: 'follow', left: 'none' });
  });
});
