// A review left before « Terminer » starts again where it was (RG-148, review-deck design D4): what
// the copy of the iPhone keeps, on the app's real routes and a relaunch.
import { screen } from 'expo-router/testing-library';

import { busyCopy } from '@/features/classification/__fixtures__/followedItem';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { faultyDb, type Faults } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { SCHEMA_VERSION } from '@/features/offline/schema';
import { writeAnswers } from '@/testing/fakeWrites';
import { openReview } from '@/testing/openReview';
import {
  alertsShown,
  chooseFromMenu,
  endTransition,
  goBack,
  press,
  renderApp,
  settle,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview, type Review } from '@/testing/review';

import {
  at,
  cardShown,
  copyWithBlock,
  headerDone,
  itemCard,
  MONDAY,
  passAll,
  place,
  pressCard,
  sentWrites,
  showReview,
} from './__fixtures__/review';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const CUISINE = 9;
const DONE = { last_review_at: '2026-12-07T02:01:00.100Z' };
type Answer = Partial<Omit<Review, 'items'>> & { items?: Item[] };

const filed = (title: string, overrides: Partial<Item> = {}) =>
  anItem({
    title,
    status: 'analyzed',
    category_id: CUISINE,
    analyzed_at: at('02:00'),
    updated_at: at('02:00'),
    ...overrides,
  });
/** « A », « B », … */
const items = (count: number) =>
  Array.from({ length: count }, (_, index) => filed(String.fromCharCode(65 + index)));
/** The item analysed again at 05:00, as an analysis writes it. */
const analysedAgain = (item: Item): Item => ({
  ...item,
  analyzed_at: at('05:00'),
  updated_at: at('05:00'),
});

/** The app on Aujourd'hui, its copy holding `held`. */
const launch = (held: Item[], options: AppOptions = {}): Promise<App> =>
  renderApp({
    now: MONDAY,
    content: copyWithBlock({ items: held, categories: [aCategory(CUISINE, 'Cuisine')] }),
    ...options,
  });

/** Opens the review from the scene, the server answering `answer`. */
async function open(app: App, answer: Answer): Promise<void> {
  app.writes.answer(writeAnswers.ok(aReview(answer)));
  await openReview();
}

async function leave(): Promise<void> {
  await goBack();
  await settle();
}

async function pass(count: number): Promise<void> {
  for (let done = 0; done < count; done += 1) {
    await pressCard('Bien rangé');
  }
}

/** The titles of the cards to see, passing them all. */
const toSee = async () => (await passAll()).cards;
/** What the copy keeps, in the order passed. */
const kept = (app: App) =>
  app.db.all<{ key: string; analyzed_ms: number | null; last_review_at: string | null }>(
    'SELECT key, analyzed_ms, last_review_at FROM passed_cards ORDER BY position',
  );

describe('A review left before Terminer loses nothing and starts again where it was', () => {
  test('A review left halfway starts again at the card not passed', async () => {
    const five = items(5);
    const app = await launch(five);
    await open(app, { items: five });
    await pass(2);
    await leave();

    const again = await launch(five, { relaunch: app, content: undefined });
    await open(again, { items: five });

    expect([cardShown(), place()]).toEqual(['C', '3 sur 5']);
    await pressCard('Précédente');
    expect([cardShown(), place()]).toEqual(['B', '2 sur 5']);
    expect([...sentWrites(app), ...sentWrites(again)]).toEqual([]);
  });

  test('A first review left halfway starts again where it was', async () => {
    const five = items(5);
    const app = await launch(five, {
      content: { items: five, lastReviewAt: null },
    });
    await open(app, { items: five, last_review_at: null });
    await pass(2);
    await leave();

    await open(app, { items: five, last_review_at: null });

    expect(place()).toBe('3 sur 5');
  });

  test('a card that came back is no longer passed', async () => {
    const five = items(5);
    const app = await launch(five);
    await open(app, { items: five });
    await pass(3);
    await pressCard('Précédente');
    await leave();

    await open(app, { items: five });

    expect([cardShown(), place()]).toEqual(['C', '3 sur 5']);
  });

  test('every card passed starts again on the last page', async () => {
    const two = items(2);
    const app = await launch(two);
    await open(app, { items: two });
    await pass(2);
    await leave();

    await open(app, { items: two });

    expect(screen.getByText('Tout est vu')).toBeVisible();
  });

  test('A new analysis keeps the cards already passed', async () => {
    const before = items(22);
    const app = await launch(before);
    await open(app, { items: before });
    await pass(15);
    await leave();
    const link = filed('Nouveau', { analyzed_at: at('08:00'), updated_at: at('08:00') });
    await app.syncs({ items: [link] });

    await open(app, { items: [link, ...before], reviewed_until: at('08:00') });

    expect(place()).toBe('16 sur 23');
    const left = await toSee();
    expect(left).toHaveLength(8);
    expect(left).toContain('Nouveau');
    app.writes.answer(writeAnswers.ok(DONE));
    await press(headerDone()!);
    await settle();
    expect(sentWrites(app)).toEqual([
      ['POST', '/api/review/done', { reviewed_until: at('08:00') }],
    ]);
  });

  test('An item analysed again comes back as a card to see', async () => {
    const [helm, ...others] = [filed('Helm'), ...items(4)] as [Item, ...Item[]];
    const five = [helm, ...others];
    const app = await launch(five);
    await open(app, { items: five });
    await pass(3);
    await leave();
    const again = analysedAgain(helm);
    await app.syncs({ items: [again] });

    await open(app, { items: [again, ...others] });

    expect(place()).toBe('3 sur 5');
    await pressCard('Précédente');
    expect(cardShown()).toBe('B');
    await pressCard('Bien rangé');
    expect((await toSee()).toSorted()).toEqual(['C', 'D', 'Helm']);
  });

  test('A card passed before a new analysis comes back at the next opening', async () => {
    const helm = filed('Helm');
    const [a, b] = items(2) as [Item, Item];
    const app = await launch([helm, a, b]);
    await open(app, { items: [helm, a, b] });
    await pass(1);
    const again = analysedAgain(helm);
    await app.syncs({ items: [again] });
    expect([cardShown(), place()]).toEqual(['A', '2 sur 3']);
    await pass(1);
    expect([cardShown(), place()]).toEqual(['B', '3 sur 3']);
    await leave();

    await open(app, { items: [again, a, b] });

    expect(place()).toBe('2 sur 3');
    expect((await toSee()).toSorted()).toEqual(['B', 'Helm']);
  });

  test('An item the copy holds in an older state is a card to see', async () => {
    const helm = filed('Helm');
    const [a, b] = items(2) as [Item, Item];
    const app = await launch([helm, a, b]);
    await open(app, { items: [helm, a, b] });
    await pass(2);
    await leave();

    await open(app, { items: [analysedAgain(helm), a, b] });

    expect(place()).toBe('2 sur 3');
    expect((await toSee()).toSorted()).toEqual(['B', 'Helm']);
  });

  test('A corrected item keeps the cards passed', async () => {
    const note = filed('Note', { category_id: null });
    const [a, b] = items(2) as [Item, Item];
    const app = await launch([note, a, b]);
    await open(app, { items: [note, a, b] });
    await pass(1);
    await leave();
    // The correction, sent and synced: it changes the item, not its analysis.
    const corrected = { ...note, category_id: CUISINE, updated_at: at('08:30') };
    await app.syncs({ items: [corrected] });

    await open(app, { items: [corrected, a, b] });

    expect(place()).toBe('2 sur 3');
    await pressCard('Précédente');
    expect(cardShown()).toBe('Note');
  });

  test('A review completed elsewhere starts at its first card', async () => {
    const five = items(5);
    const app = await launch(five);
    await open(app, { items: five });
    await pass(2);
    await leave();

    await open(app, { items: [five[1]!, five[3]!, five[4]!], last_review_at: at('01:00') });

    expect([cardShown(), place()]).toEqual(['B', '1 sur 3']);
  });

  const onlyProposal = {
    proposed_categories: [aCategory(12, 'Jardin', { status: 'proposed', item_count: 1 })],
  };

  test('A completed review leaves nothing behind', async () => {
    const app = await launch(items(1));
    await open(app, onlyProposal);
    await pressCard('Plus tard');
    await settle();
    expect((await kept(app)).map(({ key }) => key)).toEqual(['category:12']);
    app.writes.answer(writeAnswers.ok(DONE));
    await press(headerDone()!);
    await settle();
    expect(await kept(app)).toEqual([]);

    await open(app, onlyProposal);

    expect([cardShown(), place()]).toEqual(['proposal:category:12', '1 sur 1']);
  });

  test('A review completed without any date leaves nothing behind', async () => {
    const without = { ...onlyProposal, last_review_at: null, reviewed_until: null };
    const app = await launch(items(1));
    await open(app, without);
    await pressCard('Plus tard');
    await press(headerDone()!);
    await settle();
    expect(sentWrites(app)).toEqual([]);

    await open(app, without);

    expect([cardShown(), place()]).toEqual(['proposal:category:12', '1 sur 1']);
  });

  test('a completion the server did not answer forgets nothing', async () => {
    const three = items(3);
    const app = await launch(three);
    await open(app, { items: three });
    await pass(1);
    app.writes.answer(writeAnswers.problem(500));
    await press(headerDone()!);
    await settle();

    expect(alertsShown()).toHaveLength(1);
    expect(await kept(app)).toHaveLength(1);
  });

  test('What left the review is forgotten', async () => {
    const five = items(5);
    const [a, b, ...rest] = five as [Item, Item, ...Item[]];
    const app = await launch(five);
    await open(app, { items: five });
    await pass(2);
    await leave();
    await app.syncs({ deletedItems: [a.id] });

    await open(app, { items: [b, ...rest] });
    await pass(1);
    await settle();

    expect(place()).toBe('3 sur 4');
    const left = (await kept(app)).map(({ key }) => key);
    expect(left).toHaveLength(2);
    expect(left).not.toContain(`item:${a.id}`);
  });

  test('A place that is gone is no place', async () => {
    const five = items(5);
    const app = await launch(five);
    await open(app, { items: five });
    await pass(2);
    await leave();
    // The copy is erased at the next launch, as iOS may do with a cache, then synced again.
    await app.db.write((tx) => tx.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`));

    const again = await launch(five, { relaunch: app });
    await open(again, { items: five });

    expect([cardShown(), place()]).toEqual(['A', '1 sur 5']);
    expect(alertsShown()).toEqual([]);
  });

  test('A copy that cannot be opened keeps no place and stops nothing', async () => {
    const five = items(5);
    const app = await showReview(aReview({ items: five }), {
      content: copyWithBlock({ items: five }),
      openDb: async () => null,
    });
    expect([cardShown(), place()]).toEqual(['A', '1 sur 5']);

    await pass(2);
    expect([cardShown(), place()]).toEqual(['C', '3 sur 5']);
    app.writes.answer(writeAnswers.ok(DONE));
    await press(headerDone()!);
    await settle();

    expect(alertsShown()).toEqual([]);
    expect(sentWrites(app)).toHaveLength(1);
  });

  test('A busy copy holds no card back, and what was passed follows', async () => {
    const five = items(5);
    const app = await launch(five);
    await open(app, { items: five });
    const free = busyCopy(app);

    await pass(2);
    await settle();
    expect([cardShown(), place()]).toEqual(['C', '3 sur 5']);
    expect(await kept(app)).toEqual([]);
    // Left and opened again before the copy wrote anything.
    await leave();
    await open(app, { items: five });
    await free();

    expect([cardShown(), place()]).toEqual(['C', '3 sur 5']);
    expect(await kept(app)).toHaveLength(2);
  });

  test('A copy that stays busy holds the review back two seconds at most', async () => {
    const five = items(5);
    const app = await launch(five);
    await open(app, { items: five });
    await pass(2);
    await leave();
    const free = busyCopy(app);

    await open(app, { items: five });
    expect(screen.getByLabelText('Chargement de la revue…')).toBeVisible();
    await settle(2_000);
    expect([cardShown(), place()]).toEqual(['A', '1 sur 5']);
    expect(alertsShown()).toEqual([]);

    // What the copy says too late moves no card, and nothing it kept is erased.
    await free();
    expect([cardShown(), place()]).toEqual(['A', '1 sur 5']);
    expect(await kept(app)).toHaveLength(2);
    await leave();
    await open(app, { items: five });
    expect([cardShown(), place()]).toEqual(['C', '3 sur 5']);
  });

  test('A card the copy could not keep is passed all the same', async () => {
    const five = items(5);
    let faults: Faults | undefined;
    const app = await launch(five, {
      openDb: async (db) => {
        const faulty = faultyDb(db);
        faults = faulty.faults;
        return faulty.db;
      },
    });
    await open(app, { items: five });
    faults!.beforeWrite = () => {
      throw new Error('database or disk is full');
    };

    await pass(1);
    await settle();
    expect([cardShown(), place()]).toEqual(['B', '2 sur 5']);
    expect(alertsShown()).toEqual([]);
    faults!.beforeWrite = undefined;
    await pass(1);
    await leave();
    await open(app, { items: five });

    expect(place()).toBe('2 sur 5');
    expect((await toSee()).toSorted()).toEqual(['A', 'C', 'D', 'E']);
  });

  test('What is kept holds no content', async () => {
    const tatin = filed('Tarte tatin');
    const pastry = aCategory(12, 'Pâtisserie', { status: 'proposed', item_count: 1 });
    const app = await launch([tatin]);
    await open(app, { items: [tatin], proposed_categories: [pastry] });
    await passAll();
    await leave();

    const rows = await kept(app);
    expect(rows).toEqual([
      { key: 'category:12', analyzed_ms: null, last_review_at: '2026-12-04T07:12:00Z' },
      {
        key: `item:${tatin.id}`,
        analyzed_ms: Date.parse(at('02:00')),
        last_review_at: '2026-12-04T07:12:00Z',
      },
    ]);
    // Nothing of what an item or a category says; the key of a type, though, is made from its name.
    expect(JSON.stringify(rows)).not.toMatch(/Tarte tatin|Pâtisserie/);
  });

  test('an item the copy does not hold is passed, and comes back', async () => {
    const [held, late] = items(2) as [Item, Item];
    const app = await launch([held]);
    await open(app, { items: [late, held] });
    await pass(2);
    expect(itemCard()).toBeNull();
    await leave();

    await open(app, { items: [late, held] });

    expect([cardShown(), place()]).toEqual(['B', '2 sur 2']);
  });
});

test('What was put off is to see again when the review is opened again', async () => {
  const held = items(4);
  const app = await launch(held);
  await open(app, { items: held });
  await pressCard('Bien rangé');
  await pressCard('Plus tard');
  await pressCard('Bien rangé');
  expect([cardShown(), place()]).toEqual(['D', '3 sur 4']);
  await leave();

  await open(app, { items: held });

  expect([cardShown(), place()]).toEqual(['B', '3 sur 4']);
  expect(itemCard()).not.toHaveAccessibleName(/remise à plus tard/);
  await pressCard('Bien rangé');
  expect([cardShown(), place()]).toEqual(['D', '4 sur 4']);
});

test('An item to be analysed again tonight does not ask for a look the same day', async () => {
  const held = [filed('A', { read_status: 'read' }), filed('B'), filed('C')];
  const app = await launch(held);
  await open(app, { items: held });
  app.writes.fallback = () => writeAnswers.ok({});
  await press(itemCard()!);
  await settle();
  await chooseFromMenu('Réanalyser cette nuit');
  await settle();
  await endTransition();
  expect([cardShown(), place()]).toEqual(['B', '1 sur 2']);
  await leave();

  await open(app, { items: held });

  expect([cardShown(), place()]).toEqual(['B', '2 sur 3']);
});
