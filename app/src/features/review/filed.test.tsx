// A card filed by its own « Corriger » leaves by itself, and « Annuler » brings it back (RG-148,
// filing-sheet design D7), on the app's real routes and a real copy.
import { router } from 'expo-router';
import { act, fireEvent, screen, within } from 'expo-router/testing-library';

import { busyCopy, following } from '@/features/classification/__fixtures__/followedItem';
import {
  button,
  cancel,
  giveType,
  move,
  save,
} from '@/features/classification/sheet/__fixtures__/filingSheet';
import { pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import {
  aCategory,
  aContentType,
  anItem,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { CacheDb } from '@/features/offline/db/CacheDb';
import { letGo, takeCard, touchCard } from '@/testing/pan';
import {
  headerTitles,
  chooseAction,
  goBack,
  press,
  settle,
  swipeSheetDown,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

import {
  at,
  cardShown,
  copyWithBlock,
  itemCard,
  itemRow,
  place,
  pressCard,
  sentWrites,
  showAll,
  showCards,
  showReview,
} from './__fixtures__/review';

// At the standard sizes, the button of the sheet says where the item goes.
beforeEach(() => setFontScale(1));

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

const [INFRA, KUBERNETES, CUISINE] = [3, 7, 9];
const filed = (title: string, category_id: number | null, overrides: Partial<Item> = {}): Item =>
  anItem({
    title,
    status: 'analyzed',
    category_id,
    content_type: 'tutorial',
    analyzed_at: at('02:00'),
    ...overrides,
  });
const helm = () => filed('Helm', KUBERNETES);
const tatin = () => filed('Tarte tatin', CUISINE);

/** The review of `items`, on a server that follows what is written of the first one. */
function show(items: Item[], options: AppOptions = {}): Promise<App> {
  return showReview(aReview({ items }), {
    content: copyWithBlock({
      categories: [
        aCategory(INFRA, 'Infra'),
        aCategory(KUBERNETES, 'Kubernetes', { parent_id: INFRA }),
        aCategory(CUISINE, 'Cuisine'),
      ],
      contentTypes: [
        aContentType('tutorial', 'Tuto'),
        aContentType('tech_article', 'Article technique'),
      ],
      items,
    }),
    ...following(items[0]!),
    ...options,
  });
}

const onCard = () => within(itemCard()!);
const shown = () => [cardShown(), place()];

async function openSheet(): Promise<void> {
  await pressCard('Corriger');
  await settle();
}

/** Presses the button of the sheet, and stops as soon as the review is shown again. */
async function saveOnly(app: App, name: string | RegExp = /^Ranger dans /): Promise<void> {
  await fireEvent.press(button(name));
  for (let ms = 0; ms < 200 && app.pathname() !== '/review'; ms += 1) {
    await settle(1);
  }
  expect(app.pathname()).toBe('/review');
}

/** A copy whose reads wait from `hold` to `free`, as while a long sync fills it. */
function slowCopy() {
  let held: Promise<void> | null = null;
  let free = () => undefined as void;
  const openDb = async (db: CacheDb): Promise<CacheDb> => ({
    exec: (sql) => db.exec(sql),
    run: (sql, params) => db.run(sql, params),
    write: (task) => db.write(task),
    close: () => db.close(),
    all: async (sql, params) => {
      await held;
      return db.all(sql, params);
    },
    first: async (sql, params) => {
      await held;
      return db.first(sql, params);
    },
  });
  return {
    openDb,
    hold: () => {
      held = new Promise((resolve) => {
        free = resolve;
      });
    },
    free: () => {
      held = null;
      free();
    },
  };
}

describe('Bien rangé or a filing goes to the next card and records nothing', () => {
  test('A card filed in the sheet goes to its new category by itself', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();
    expect(headerTitles()).toContain('Corriger');
    await move('Cuisine');

    await saveOnly(app, 'Ranger dans Cuisine');
    await settle(300);
    expect(shown()).toEqual(['Helm', '1 sur 2']);
    expect(onCard().getByText('Cuisine')).toBeVisible();
    await settle(400);

    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);
    expect(toastText()).toBe('Rangé dans Cuisine.');
    expect(sentWrites(app).map(([, path]) => path)).toEqual([
      expect.stringMatching(/^\/api\/items/),
    ]);
    // Once: nothing is left to pass.
    await settle(2_000);
    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('Annuler of the message brings the card back', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();
    await move('Cuisine');
    await save();
    await settle();
    expect(cardShown()).toBe('Tarte tatin');

    await pressUndo();
    await settle();

    expect(shown()).toEqual(['Helm', '1 sur 2']);
    expect(onCard().getByText('Infra › Kubernetes')).toBeVisible();
    // It stays, and nothing was said of the review.
    await settle(2_000);
    expect(cardShown()).toBe('Helm');
    expect(sentWrites(app).map(([, path]) => path)).not.toContain('/api/review/done');
  });

  test('Annuler of the message brings back no other card', async () => {
    const app = await show([helm(), tatin(), filed('Pain', CUISINE)]);
    await openSheet();
    await move('Cuisine');
    await save();
    await settle();
    await pressCard('Bien rangé');
    expect(shown()).toEqual(['Pain', '3 sur 3']);

    await pressUndo();
    await settle();

    expect(shown()).toEqual(['Pain', '3 sur 3']);
    expect(sentWrites(app).at(-1)?.[2]).toEqual({
      category_id: KUBERNETES,
      secondary_category_ids: [],
    });
  });

  test('The sheet closed without its button keeps the card', async () => {
    const app = await show([helm(), tatin()]);

    for (const close of [cancel, swipeSheetDown]) {
      await openSheet();
      await move('Cuisine');
      await close();
      await settle(2_000);

      expect(shown()).toEqual(['Helm', '1 sur 2']);
      expect(onCard().getByText('Infra › Kubernetes')).toBeVisible();
    }
    expect(sentWrites(app)).toEqual([]);
  });

  test('An item filed from its fiche keeps its card', async () => {
    const app = await show([helm(), tatin()]);
    // Its own « Corriger » before: given up, it says nothing of what is done next.
    await openSheet();
    await cancel();
    await press(itemCard()!);
    await settle();
    await press(
      within(screen.getByTestId('fiche-review-bar')).getByRole('button', { name: 'Corriger' }),
    );
    await settle();
    await move('Cuisine');
    await save();
    await settle(2_000);
    expect(app.pathname()).toMatch(/^\/item\//);

    await goBack();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 2']);
    expect(onCard().getByText('Cuisine')).toBeVisible();
  });

  test('Corriger works without network', async () => {
    const app = await show([helm(), tatin()]);
    app.writes.networkOff = true;
    app.server.fallback = () => answers.noAnswer();
    await openSheet();
    await giveType('Article technique');

    await saveOnly(app);
    await settle(300);
    expect(onCard().getByText(/Article technique$/)).toBeVisible();
    await settle(500);

    expect(cardShown()).toBe('Tarte tatin');
    expect(await app.queue.pending()).toHaveLength(1);
  });

  test('an item filed from the list keeps its card', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();
    await cancel();
    await showAll();
    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();
    await move('Cuisine');
    await save();
    await settle(2_000);
    expect(app.pathname()).toBe('/review');

    await showCards();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 2']);
    expect(onCard().getByText('Cuisine')).toBeVisible();
  });

  test('Annuler of a filing made from the list moves no card', async () => {
    const app = await show([helm(), tatin()]);
    const passed = () => app.db.all('SELECT key FROM passed_cards');
    await pressCard('Bien rangé');
    const kept = await passed();
    expect(kept).toHaveLength(1);

    await showAll();
    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();
    await move('Cuisine');
    await save();
    await settle();
    await pressUndo();
    await showCards();
    await settle(2_000);

    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);
    expect(await passed()).toEqual(kept);
  });

  test('Annuler of a filing made from the fiche moves no card', async () => {
    const app = await show([helm(), tatin()]);
    const inFiche = (name: string) =>
      within(screen.getByTestId('fiche-review-bar')).getByRole('button', { name });
    await press(itemCard()!);
    await settle();
    await press(inFiche('Corriger'));
    await settle();
    await move('Cuisine');
    await save();
    await settle();
    await press(inFiche('Bien rangé'));
    await settle(900);
    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);

    await pressUndo();
    await settle(2_000);

    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);
    expect(await app.db.all('SELECT key FROM passed_cards')).toHaveLength(1);
  });

  test('filed from its card, then from the list: Annuler of the second moves no card', async () => {
    await show([helm(), tatin()]);
    await openSheet();
    await move('Cuisine');
    await save();
    await settle();
    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);

    await showAll();
    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();
    await move('Infra');
    await save();
    await settle();
    await pressUndo();
    await showCards();
    await settle();

    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('its button passes the card without any change too', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();

    await save('Ranger dans Kubernetes');
    await settle();

    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);
    expect(sentWrites(app)).toEqual([]);
  });

  test('a card taken to the left, or corrected by VoiceOver, leaves the same way', async () => {
    await show([helm(), filed('Pain', KUBERNETES), tatin()]);
    await takeCard(-0.4);
    await letGo();
    await settle();
    await move('Cuisine');
    await save();
    await settle();
    expect(shown()).toEqual(['Pain', '2 sur 3']);

    await chooseAction(itemCard()!, 'Corriger…');
    await settle();
    await move('Cuisine');
    await save();
    await settle();
    expect(shown()).toEqual(['Tarte tatin', '3 sur 3']);
  });

  test('the last card filed leads to the last page, completing nothing', async () => {
    const app = await show([helm()]);
    await openSheet();
    await move('Cuisine');
    await save();
    await settle();

    expect(screen.getByText('Tout est vu')).toBeVisible();
    expect(sentWrites(app).map(([, path]) => path)).not.toContain('/api/review/done');
  });

  test('what the iPhone could not keep whole passes nothing', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();
    await move('Cuisine');
    await giveType('Article technique');
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));
    await save();
    expect(app.pathname()).toMatch(/^\/filing\//);

    await cancel();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 2']);
  });
});

describe('How long a card filed in its sheet waits', () => {
  /** Files Helm in Cuisine, up to the moment the review is shown again. */
  async function fileHelm(options: AppOptions = {}, beforeSaving?: () => void): Promise<App> {
    const app = await show([helm(), tatin(), filed('Pain', CUISINE)], options);
    await openSheet();
    await move('Cuisine');
    beforeSaving?.();
    await saveOnly(app);
    return app;
  }

  test('420 ms from the return to the review, the time the sheet takes to go', async () => {
    await fileHelm();

    await settle(415);
    expect(cardShown()).toBe('Helm');
    await settle(10);

    expect(shown()).toEqual(['Tarte tatin', '2 sur 3']);
  });

  test('until the copy is read again, to leave for its new category', async () => {
    const copy = slowCopy();
    await fileHelm({ openDb: copy.openDb }, copy.hold);

    await settle(600);
    expect(cardShown()).toBe('Helm');
    expect(onCard().getByText('Infra › Kubernetes')).toBeVisible();
    copy.free();
    await settle(20);

    expect(shown()).toEqual(['Tarte tatin', '2 sur 3']);
  });

  test('800 ms at most, whatever the copy answers', async () => {
    const copy = slowCopy();
    await fileHelm({ openDb: copy.openDb }, copy.hold);

    await settle(795);
    expect(cardShown()).toBe('Helm');
    await settle(10);

    expect(shown()).toEqual(['Tarte tatin', '2 sur 3']);
    copy.free();
    await settle();
  });

  test('a quick touch meanwhile passes one card, not two', async () => {
    await fileHelm();
    await settle(200);

    await pressCard('Bien rangé');
    await settle(2_000);

    expect(shown()).toEqual(['Tarte tatin', '2 sur 3']);
  });

  test('a card passed, then brought back meanwhile, stays', async () => {
    await fileHelm();
    await settle(100);

    await pressCard('Bien rangé');
    await pressCard('Précédente');
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 3']);
  });

  test('« Corriger » again meanwhile decides alone', async () => {
    await fileHelm();
    await settle(100);

    await pressCard('Corriger');
    await settle(2_000);
    await swipeSheetDown();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 3']);
  });

  test('filed again at once, it waits as long again: nothing is left of the first wait', async () => {
    const app = await fileHelm();
    await settle(100);

    await pressCard('Corriger');
    await saveOnly(app);
    await settle(400);
    expect(shown()).toEqual(['Helm', '1 sur 3']);
    await settle(40);

    expect(place()).toBe('2 sur 3');
  });

  test('A finger on the card keeps it', async () => {
    await fileHelm();
    await settle(350);

    await takeCard(0.1);
    await settle(2_000);
    expect(shown()).toEqual(['Helm', '1 sur 3']);
    await letGo();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 3']);
  });

  test('so does one that has not moved yet, as to scroll or to open the fiche', async () => {
    await fileHelm();
    await settle(350);

    await touchCard();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 3']);
  });

  test('a card whose fiche is opened meanwhile stays, under it and after', async () => {
    const app = await fileHelm();
    await settle(100);

    await press(itemCard()!);
    await settle(2_000);
    expect(app.pathname()).toMatch(/^\/item\//);
    await goBack();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 3']);
  });

  test('the list shown meanwhile, no card passes behind it', async () => {
    await fileHelm();
    await settle(100);

    await showAll();
    await settle(2_000);
    await showCards();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 3']);
  });

  test('a review left meanwhile passes nothing: Helm is to see when it is opened again', async () => {
    const app = await fileHelm();
    await settle(100);

    await goBack();
    await settle(2_000);

    expect(app.pathname()).toBe('/');
    expect(await app.db.all('SELECT key FROM passed_cards')).toEqual([]);
  });

  test('« Annuler » before the card has left keeps it', async () => {
    const copy = slowCopy();
    await fileHelm({ openDb: copy.openDb }, copy.hold);
    await settle(500);
    expect(cardShown()).toBe('Helm');

    await pressUndo();
    copy.free();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 3']);
    expect(onCard().getByText('Infra › Kubernetes')).toBeVisible();
  });

  test('a sheet pulled down while it writes passes the card once all is written', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();
    await move('Cuisine');
    const free = busyCopy(app);
    await press(button('Ranger dans Cuisine'));
    await swipeSheetDown();
    await settle(2_000);
    expect(app.pathname()).toBe('/review');
    expect(cardShown()).toBe('Helm');

    await free();
    await settle(500);

    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('pulled down while it writes, then opened again: this second sheet decides alone', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();
    await move('Cuisine');
    const free = busyCopy(app);
    await press(button('Ranger dans Cuisine'));
    await swipeSheetDown();
    await openSheet();

    // What the first one wrote is kept, under the second.
    await free();
    await settle();
    await swipeSheetDown();
    await settle(2_000);
    expect(shown()).toEqual(['Helm', '1 sur 2']);

    await openSheet();
    await save();
    await settle();
    expect(shown()).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('pulled down while it writes, a finger then on the card: it stays', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();
    await move('Cuisine');
    const free = busyCopy(app);
    await press(button('Ranger dans Cuisine'));
    await swipeSheetDown();
    await takeCard(0.1);

    await free();
    await settle(2_000);
    await letGo();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 2']);
  });

  test('pulled down while it writes, then the fiche opened: the card stays', async () => {
    const item = helm();
    const app = await show([item, tatin()]);
    await openSheet();
    await move('Cuisine');
    const free = busyCopy(app);
    await press(button('Ranger dans Cuisine'));
    await swipeSheetDown();
    await act(async () =>
      router.navigate({ pathname: '/item/[id]', params: { id: item.id, from: 'review' } }),
    );
    await settle();

    await free();
    await settle(2_000);
    await goBack();
    await settle(2_000);

    expect(shown()).toEqual(['Helm', '1 sur 2']);
    expect(onCard().getByText('Cuisine')).toBeVisible();
  });

  test('a change of the copy just before does not send it to its former category', async () => {
    const app = await show([helm(), tatin()]);
    await openSheet();
    await move('Cuisine');
    // The next change is then told 300 ms later.
    await act(async () =>
      app.engine.writeItem(tatin().id, async () => undefined, { notify: true }),
    );

    await saveOnly(app);
    await settle(419);
    expect(cardShown()).toBe('Helm');
    expect(onCard().getByText('Cuisine')).toBeVisible();
    await settle(400);

    expect(cardShown()).toBe('Tarte tatin');
  });
});
