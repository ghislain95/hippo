// The state of the events of the editions in the copy (offline-cache, edition-redesign design D3,
// D14): the real engine on node:sqlite, the editions answered by `h.server.editions`, the marks
// received by FakeWrites. Every title is fictitious.
import {
  anEdition,
  anEditionStory,
  anItem,
  lastPage,
  type Edition,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  closeApp,
  setUp,
  syncLast,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { asVersion6 } from '@/features/offline/__fixtures__/olderCopy';
import { editionOf } from '@/features/offline/editions';
import { listItems } from '@/features/offline/queries';
import type { MarkedStory } from '@/features/offline/queue/StoryMarks';
import { SCHEMA_VERSION, schemaVersion } from '@/features/offline/schema';
import { writeAnswers } from '@/testing/fakeWrites';

afterEach(tearDown);

const DAY = '2026-12-16';
const EDITION = anEdition(DAY, {
  general: [
    anEditionStory({ id: 21, title: 'Arvenel : le budget adopté' }),
    anEditionStory({ id: 22, title: 'Lorme : le pont rouvert' }),
  ],
});
const FIRST: MarkedStory = { date: DAY, madeAt: EDITION.made_at, storyId: 21 };

/** The app on the morning of 16 December, on a server that answers empty syncs. */
async function morning(folder?: string): Promise<Harness> {
  const h = await setUp(folder);
  h.clock.ms = Date.parse('2026-12-16T07:00:00+01:00');
  h.server.fallback = () => answers.page(lastPage({}, 'T'));
  h.writes.fallback = () => writeAnswers.ok({});
  return h;
}

async function syncAll(h: Harness): Promise<void> {
  await h.engine.sync();
  await h.engine.idle();
}

/** The edition with the second event as the other iPhone left it. */
const withSecond = (state: { read: boolean; dismissed: boolean }): Edition => ({
  ...EDITION,
  story_states: [
    { id: 21, read: false, dismissed: false },
    { id: 22, ...state },
  ],
});

const statesShown = async (h: Harness) => (await h.engine.shownEdition(DAY))?.states;

describe('The copy holds the state of the events of each edition', () => {
  test('A dismissal made on the other iPhone arrives with the list', async () => {
    const h = await morning();
    h.server.editions.kept = [EDITION];
    await syncAll(h);
    h.server.editions.requests.length = 0;
    let told = 0;
    h.engine.onApplied(() => {
      told += 1;
    });

    h.server.editions.kept = [withSecond({ read: true, dismissed: true })];
    await syncAll(h);

    expect(await statesShown(h)).toEqual({
      21: { read: false, dismissed: false },
      22: { read: true, dismissed: true },
    });
    expect(h.server.editions.listsAsked).toBe(1);
    expect(h.server.editions.daysAsked).toEqual([]);
    expect(told).toBeGreaterThan(0);
  });

  test('A mark waiting is shown over the list', async () => {
    const h = await morning();
    h.server.editions.kept = [
      {
        ...EDITION,
        story_states: [
          { id: 21, read: true, dismissed: false },
          { id: 22, read: false, dismissed: false },
        ],
      },
    ];
    await syncAll(h);
    h.writes.networkOff = true;

    await h.engine.markStory(FIRST, { read: false });
    await syncAll(h);

    expect((await statesShown(h))?.[21]).toEqual({ read: false, dismissed: false });
    expect(await h.marks.all()).toHaveLength(1);
  });

  test('an edition whose state is not known yet shows no event read nor dismissed', async () => {
    const h = await morning();
    // As a server older than the states answers it.
    const { story_states: _, ...untold } = EDITION;
    h.server.editions.kept = [untold as Edition];

    await syncAll(h);

    expect(await statesShown(h)).toEqual({
      21: { read: false, dismissed: false },
      22: { read: false, dismissed: false },
    });
  });

  test('a list that tells nothing new tells the screens nothing', async () => {
    const h = await morning();
    h.server.editions.kept = [withSecond({ read: true, dismissed: false })];
    await syncAll(h);
    let told = 0;
    h.engine.onApplied(() => {
      told += 1;
    });

    await syncAll(h);

    expect(told).toBe(0);
  });
});

describe('The editions of an older copy are asked again for their identifiers', () => {
  test('A copy of the former version gets its editions again', async () => {
    const item = anItem();
    const readAt = '2026-12-16T06:12:00Z';
    const told = anEdition(DAY, { ...EDITION, read_at: readAt, story_states: undefined });
    // As a server older than the marks answered it: no identifier, no state.
    const { story_states: _, ...untoldHead } = told;
    const untold = {
      ...untoldHead,
      general: told.general.map(({ id: _id, ...story }) => story),
    } as unknown as Edition;
    const first = await morning();
    await syncLast(first, { items: [item] }, 'T1');
    first.server.editions.kept = [told];
    first.server.editions.answer(DAY, answers.json(untold));
    first.server.answer(answers.page(lastPage({}, 'T1')));
    await syncAll(first);
    await asVersion6(first.db);
    await closeApp(first);

    const h = await morning(first.folder);
    h.server.editions.kept = [told];
    h.server.answer(answers.noAnswer());
    await syncAll(h);
    expect(await schemaVersion(h.db)).toBe(SCHEMA_VERSION);
    expect((await listItems(h.db)).map(({ summary }) => summary.id)).toEqual([item.id]);
    expect(await editionOf(h.db, DAY)).toEqual({ edition: untold, read: true });
    expect(await statesShown(h)).toEqual({});
    expect(h.server.editions.daysAsked).toEqual([]);

    await syncAll(h);
    expect(h.server.requests.map(({ syncToken }) => syncToken)).toEqual(['T1', 'T1']);
    expect(h.server.editions.daysAsked).toEqual([DAY]);
    expect(await editionOf(h.db, DAY)).toEqual({ edition: told, read: true });
    expect(await statesShown(h)).toEqual({
      21: { read: true, dismissed: false },
      22: { read: true, dismissed: false },
    });
  });
});
