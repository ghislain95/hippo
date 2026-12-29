// What the user does to the passages of a fiche, without network then sent (offline-writes, RG-102,
// RG-164, fiche-passages design D4, D8): the real engine, copy and queue on node:sqlite. The server that
// keeps the records follows the contract, written here and never taken from the app's own rules.
import {
  anItem,
  aPassage,
  beforePassages,
  genericFiche,
  lastPage,
  type Item,
  type Passage,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { setUp, syncLast, tearDown, type Harness } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { passagesOf, shownFiche } from '@/features/offline/passages';
import { getFicheEntry } from '@/features/offline/queries';
import type { Refusal } from '@/features/offline/replay';
import { writeAnswers, type SeenWrite } from '@/testing/fakeWrites';

afterEach(tearDown);

const SUMMARY = { path: 'summary', text: 'Un pain sans pétrir.' };
const FIRST = { path: 'key_points/0', text: 'Une nuit de repos.' };
const SECOND = { path: 'key_points/1', text: 'Un four très chaud.' };
const aBread = (overrides: Partial<Item> = {}) =>
  anItem({
    analyzed_at: '2026-11-20T03:00:00Z',
    fiche: {
      ...genericFiche(SUMMARY.text),
      key_points: [FIRST.text, SECOND.text],
    } as Item['fiche'],
    ...overrides,
  });

/** A server that holds `item` and takes what is done to its passages, for one iPhone or two. */
function serverOf(item: Item) {
  let held = item;
  const without = (id: string) => held.passages.filter((passage) => passage.id !== id);
  return {
    held: () => held,
    connect(h: Harness) {
      h.server.fallback = () => answers.page(lastPage({ items: [held] }, 'T2'));
      h.writes.fallback = ({ body }: SeenWrite) => {
        const { passage, removed_passage: removed } = body as {
          passage?: Passage;
          removed_passage?: string;
        };
        const passages = without(passage?.id ?? removed ?? '');
        held = { ...held, passages: passage === undefined ? passages : [...passages, passage] };
        return writeAnswers.ok(held);
      };
    },
  };
}

/** An iPhone that holds `item`, without network. */
async function offline(item: Item): Promise<Harness> {
  const h = await setUp();
  await syncLast(h, { items: [item] }, 'T1');
  h.writes.networkOff = true;
  h.server.fallback = () => answers.noAnswer();
  return h;
}

async function backOnline(h: Harness): Promise<void> {
  await h.engine.idle();
  h.writes.networkOff = false;
  await h.engine.sync();
  await h.engine.idle();
}

const itemOf = async (h: Harness, { id }: Item) =>
  (await getFicheEntry(h.db, await h.queue.pendingFor(id), id))!.item;
const ficheOf = async (h: Harness, item: Item) => shownFiche(await itemOf(h, item)).fiche;
const bodies = (h: Harness) => h.writes.requests.map(({ body }) => body);

describe('A passage is queued and shown at once', () => {
  test('Two passages are two writes', async () => {
    const item = aBread();
    const h = await offline(item);
    const writes = createItemWrites(h.engine);
    const draft = aPassage(item, FIRST, 'Deux nuits.');
    const changed = { ...draft, text: 'Deux nuits au froid.' };
    const annotated = aPassage(item, SECOND, 'Le mien monte à 250.', { change: 'annotated' });

    await writes.setPassage(item.id, draft);
    await writes.setPassage(item.id, annotated);
    await writes.setPassage(item.id, changed);

    expect(await ficheOf(h, item)).toMatchObject({ key_points: [changed.text, SECOND.text] });
    expect(shownFiche(await itemOf(h, item)).annotations).toEqual([annotated]);
    const server = serverOf(item);
    server.connect(h);
    await backOnline(h);
    expect(bodies(h)).toEqual([{ passage: annotated }, { passage: changed }]);
    expect(h.writes.requests.map(({ method, path }) => `${method} ${path}`)).toEqual(
      Array(2).fill(`PATCH /api/items/${item.id}`),
    );
    expect(await h.queue.pending()).toEqual([]);
    expect(passagesOf(await itemOf(h, item))).toEqual([annotated, changed]);
  });

  test('A passage put back before it left', async () => {
    const item = aBread();
    const h = await offline(item);
    const writes = createItemWrites(h.engine);
    const changed = aPassage(item, FIRST, 'Deux nuits.');
    await writes.setPassage(item.id, changed);

    await writes.removePassage(item.id, changed.id);

    expect(await ficheOf(h, item)).toEqual(item.fiche);
    const server = serverOf(item);
    server.connect(h);
    await backOnline(h);
    expect(bodies(h)).toEqual([{ removed_passage: changed.id }]);
    expect(server.held().passages).toEqual([]);
    expect(await ficheOf(h, item)).toEqual(item.fiche);
  });

  test('Two iPhones overwrite nothing', async () => {
    const item = aBread();
    const [mine, theirs] = [await offline(item), await offline(item)];
    await createItemWrites(mine.engine).setPassage(item.id, aPassage(item, FIRST, 'Deux nuits.'));
    await createItemWrites(theirs.engine).setPassage(item.id, aPassage(item, SECOND, '250 °C.'));
    const server = serverOf(item);
    server.connect(mine);
    server.connect(theirs);

    await backOnline(mine);
    await backOnline(theirs);
    await mine.engine.sync();
    await mine.engine.idle();

    for (const h of [mine, theirs]) {
      expect(await ficheOf(h, item)).toMatchObject({ key_points: ['Deux nuits.', '250 °C.'] });
    }
  });

  test('A server that does not know the passages says so once', async () => {
    const item = beforePassages(aBread());
    const h = await offline(item);
    const refusals: Refusal[][] = [];
    h.engine.onRefusals((run) => refusals.push(run));
    await createItemWrites(h.engine).setPassage(item.id, aPassage(item, FIRST, 'Deux nuits.'));
    expect(await ficheOf(h, item)).toMatchObject({ key_points: ['Deux nuits.', SECOND.text] });
    h.server.fallback = () => answers.page(lastPage({ items: [item] }, 'T2'));
    h.writes.fallback = () => writeAnswers.problem(400);

    await backOnline(h);
    await h.engine.sync();
    await h.engine.idle();

    expect(await h.queue.pending()).toEqual([]);
    expect(await itemOf(h, item)).toEqual(item);
    expect(refusals).toEqual([[{ kind: 'passage', problemType: 'about:blank' }]]);
    expect(h.writes.requests).toHaveLength(1);
  });

  test('what is written is cleaned as the server does, before it is shown', async () => {
    const item = anItem({
      analyzed_at: '2026-11-20T03:00:00Z',
      fiche: {
        template: 'recipe',
        servings: null,
        prep_minutes: null,
        cook_minutes: null,
        ingredients: [{ name: 'farine', quantity: '500 g' }],
        steps: [],
        tips: [],
      },
    });
    const h = await offline(item);
    const flour = { path: 'ingredients/0', text: 'farine', quantity: '500 g' };
    const writes = createItemWrites(h.engine);

    const passage = aPassage(item, flour, '\u0085 seigle\n\n complet \n', {
      quantity: ' 450\n g ',
    });
    await writes.setPassage(item.id, passage);
    const [written] = passagesOf(await itemOf(h, item));
    expect(written).toEqual({ ...passage, text: 'seigle\n\n complet', quantity: '450 g' });
    await writes.setPassage(item.id, { ...passage, quantity: ' \n' });
    expect(passagesOf(await itemOf(h, item))[0]?.quantity).toBeNull();
    // What Hippo wrote is sent as it is: it proves the place.
    const removed = aPassage(item, { ...flour, text: ' farine ' }, null, { change: 'removed' });
    await writes.setPassage(item.id, removed);
    expect((await h.queue.pending()).at(-1)?.body).toEqual({ passage: removed });
  });
});
