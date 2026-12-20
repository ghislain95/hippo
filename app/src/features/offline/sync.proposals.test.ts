// The proposals of less room in the copy (offline-cache, dismiss-learns design D7, D8, RG-141): the
// real engine on node:sqlite, the proposals answered with the list of `h.server.editions`. Every
// topic is fictitious.
import { anEdition, anItem, headOf, lastPage } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { closeApp, setUp, tearDown, type Harness } from '@/features/offline/__fixtures__/harness';
import { asVersion8 } from '@/features/offline/__fixtures__/olderCopy';
import { heldGestures } from '@/features/offline/gestures';
import { heldProposals, type LessProposal } from '@/features/offline/proposals';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';

afterEach(tearDown);

const JAVA: LessProposal = { topic_id: 7, name: 'Java et JVM', dismissed: 3 };
const RUST: LessProposal = { topic_id: 9, name: 'Rust', dismissed: 4 };

async function morning(folder?: string, token?: string): Promise<Harness> {
  const h = await setUp(folder, token);
  h.clock.ms = Date.parse('2026-12-17T07:00:00+01:00');
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  h.server.editions.kept = [anEdition('2026-12-17')];
  return h;
}

async function syncAll(h: Harness): Promise<void> {
  await h.engine.sync();
  await h.engine.idle();
}

/** A copy that holds `proposals`, as a sync brought them. */
async function holding(proposals: LessProposal[], folder?: string): Promise<Harness> {
  const h = await morning(folder);
  h.server.editions.lessProposals = proposals;
  await syncAll(h);
  return h;
}

describe('The copy holds the proposals of less room', () => {
  test('A proposal arrives with the list', async () => {
    const h = await morning();
    h.server.editions.lessProposals = [RUST, JAVA];
    let told = 0;
    h.engine.onApplied(() => {
      told += 1;
    });

    await syncAll(h);

    // In the order of the list, the most dismissed first.
    expect(await heldProposals(h.db)).toEqual([RUST, JAVA]);
    expect(told).toBeGreaterThan(0);
  });

  test('A proposal declined on the other iPhone leaves', async () => {
    const h = await holding([JAVA]);
    h.server.editions.lessProposals = [];

    await syncAll(h);

    expect(await heldProposals(h.db)).toEqual([]);
  });

  test('Without network the proposals are kept', async () => {
    const first = await holding([JAVA]);
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.fallback = () => answers.noAnswer();
    h.server.editions.answer('list', answers.noAnswer());
    await syncAll(h);

    expect(await heldProposals(h.db)).toEqual([JAVA]);
  });

  test('Another token loses the proposals', async () => {
    const first = await holding([JAVA]);
    await closeApp(first);

    const h = await morning(first.folder, 'token-b-0123456789abcdef0123456789');
    await h.engine.database();

    expect(await heldProposals(h.db)).toEqual([]);
  });

  test('a full resync keeps the proposals', async () => {
    const h = await holding([JAVA]);
    h.server.editions.answer('list', answers.noAnswer());
    h.server.answer(answers.expired(), answers.page(lastPage({ items: [anItem()] }, 'T2')));

    await syncAll(h);

    expect(await heldProposals(h.db)).toEqual([JAVA]);
  });

  test('a server older than the proposals leaves none', async () => {
    const h = await holding([JAVA]);
    h.server.editions.lessProposals = null;

    await syncAll(h);

    expect(await heldProposals(h.db)).toEqual([]);
  });

  test('proposals out of the contract keep those held, and the editions still come', async () => {
    const h = await holding([JAVA]);
    h.server.editions.kept = [anEdition('2026-12-16'), anEdition('2026-12-17')];
    h.server.editions.answer(
      'list',
      answers.json({
        editions: h.server.editions.kept.map(headOf),
        less_proposals: [{ topic_id: 'sept', name: 'Java et JVM', dismissed: 3 }],
      }),
    );

    await syncAll(h);

    expect(await heldProposals(h.db)).toEqual([JAVA]);
    expect(await h.db.all('SELECT date FROM editions ORDER BY date')).toEqual([
      { date: '2026-12-16' },
      { date: '2026-12-17' },
    ]);
  });

  test('A proposal answered by the server leaves the copy at once', async () => {
    const h = await holding([RUST, JAVA]);

    await h.engine.dropProposal(RUST.topic_id);

    expect(await heldProposals(h.db)).toEqual([JAVA]);
  });

  test('a list read before a proposal was answered does not bring it back', async () => {
    const h = await holding([JAVA]);
    const held = h.server.hold();
    h.server.editions.answer('list', held.answer);

    const asked = h.server.editions.requests.length;
    const syncing = syncAll(h);
    await h.server.editions.receivedRequests(asked + 1);
    await h.engine.dropProposal(JAVA.topic_id);
    held.release(
      answers.json({ editions: h.server.editions.kept.map(headOf), less_proposals: [JAVA] }),
    );
    await syncing;

    expect(await heldProposals(h.db)).toEqual([]);
  });

  test('a copy of version 8 gets the table of the proposals, its editions kept', async () => {
    const first = await morning();
    first.server.gestures.kept = { right: 'follow', left: 'dismiss' };
    first.server.itemGestures.kept = { right: 'pin', left: 'read' };
    await syncAll(first);
    await asVersion8(first.db);
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.fallback = () => answers.noAnswer();
    h.server.editions.answer('list', answers.noAnswer());
    await h.engine.database();

    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect(await heldProposals(h.db)).toEqual([]);
    expect(await h.db.all('SELECT date FROM editions')).toEqual([{ date: '2026-12-17' }]);
    // The swipe settings of version 8 stay as they were.
    expect(await heldGestures(h.db, 'edition')).toEqual({ right: 'follow', left: 'dismiss' });
    expect(await heldGestures(h.db, 'item')).toEqual({ right: 'pin', left: 'read' });
  });
});
