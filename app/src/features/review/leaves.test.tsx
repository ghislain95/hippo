// What leaves the review while it is open (RG-70, RG-148, review-later design D3): an item deleted, or
// asked to be analysed again tonight, on the app's real routes and a real copy.
import { fireEvent, screen, within } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { toastText } from '@/features/edition/__fixtures__/edition';
import { tutorialFiche } from '@/features/fiche/__fixtures__/fiche';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { outlineOf } from '@/features/fiche/templates/outline';
import { templateFor } from '@/features/fiche/templates/templateFor';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers, type SeenWrite, type WriteAnswer } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseFromMenu,
  endTransition,
  goBack,
  press,
  pressAlertButton,
  screenText,
  settle,
  type App,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import { CardDeck } from '@/ui/motion/CardDeck';

import {
  at,
  bottomDone,
  cardShown,
  copyWithBlock,
  inDeck,
  inReview,
  itemCard,
  itemRow,
  place,
  pressCard,
  rowTitles,
  sentWrites,
  showAll,
  showCards,
  showReview,
  today,
} from './__fixtures__/review';

// As it is, telling what the review gives it.
jest.mock('@/ui/motion/CardDeck', () => {
  const actual = jest.requireActual<typeof import('@/ui/motion/CardDeck')>('@/ui/motion/CardDeck');
  return { ...actual, CardDeck: jest.fn(actual.CardDeck) };
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const CUISINE = 9;
const filed = (title: string): Item =>
  anItem({
    title,
    status: 'analyzed',
    category_id: CUISINE,
    read_status: 'read',
    analyzed_at: at('02:00'),
    fiche: tutorialFiche(),
  });

/** The server answers `answer` to a deletion or an analysis, and takes everything else. */
function serverAnswers(app: App, method: 'DELETE' | 'POST', answer: WriteAnswer): void {
  app.writes.fallback = (seen: SeenWrite) =>
    seen.method === method ? answer : writeAnswers.ok({});
}

/** The app on the review of items of these titles, the copy holding them. */
const show = (...titles: string[]): Promise<App> => {
  const items = titles.map(filed);
  return showReview(aReview({ items }), {
    content: copyWithBlock({ categories: [aCategory(CUISINE, 'Cuisine')], items }),
  });
};

async function openCard(): Promise<void> {
  await press(itemCard()!);
  await settle();
}

/** Deletes the item whose fiche is shown, up to the answer of the server. */
async function deleteShown(): Promise<void> {
  await chooseFromMenu('Supprimer');
  await pressAlertButton('Supprimer');
}

/** An analysis for tonight asked in the fiche shown, the server having not answered yet: its answer. */
async function askTonight(app: App): Promise<() => Promise<void>> {
  const { answer, release } = app.writes.hold();
  serverAnswers(app, 'POST', answer);
  await chooseFromMenu('Réanalyser cette nuit');
  return async () => {
    release(writeAnswers.ok({}));
    await settle();
  };
}

const pressBar = async (name: string) => {
  await press(within(screen.getByTestId('fiche-review-bar')).getByRole('button', { name }));
  await settle();
};

/** Once the fiche is closed, as iOS tells it. */
async function closed(): Promise<void> {
  await settle();
  await endTransition();
  await settle();
}

/** The card that goes out of the pile, and where to. */
function goesOut() {
  const { move, goalOf } = jest.mocked(CardDeck).mock.lastCall![0];
  return move?.way === 'out' ? goalOf({ key: move.key }, move.way) : null;
}

describe('An item that leaves the review while it is open takes its card away', () => {
  test('An item deleted from its fiche has no card any more', async () => {
    const app = await show('Helm', 'Tarte tatin', 'Vélo');
    serverAnswers(app, 'DELETE', writeAnswers.noContent());
    await openCard();

    await deleteShown();
    await closed();

    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '1 sur 2']);
    expect(inReview().getByText(/^2 éléments rangés/)).toBeVisible();
    expect(today().getByRole('button', { name: 'Précédente' })).toBeDisabled();
    await showAll();
    expect(rowTitles()).toEqual(['Tarte tatin', 'Vélo']);
  });

  test('The card of a deleted item stays until its fiche is closed', async () => {
    const app = await show('Helm', 'Tarte tatin', 'Vélo');
    serverAnswers(app, 'DELETE', writeAnswers.noContent());
    const { essential } = outlineOf(templateFor(tutorialFiche()));
    await openCard();
    await deleteShown();

    // It has started to close: the review has the focus, and iOS has not told the end yet.
    expect(app.pathname()).toBe('/review');
    expect(cardShown()).toBe('Helm');
    expect(inReview().getByText(essential!)).toBeVisible();
    expect(inReview().getAllByText('Cuisine')).not.toHaveLength(0);

    await endTransition();
    expect(cardShown()).toBe('Tarte tatin');

    // iOS says nothing of the next one.
    await openCard();
    await deleteShown();
    expect(cardShown()).toBe('Tarte tatin');
    await settle(1_000);
    expect([cardShown(), place()]).toEqual(['Vélo', '1 sur 1']);
  });

  test('An item deleted from the list leaves the list and the cards', async () => {
    const app = await show('Helm', 'Tarte tatin', 'Vélo');
    serverAnswers(app, 'DELETE', writeAnswers.noContent());
    await pressCard('Bien rangé');
    await pressCard('Bien rangé');
    await showAll();
    await press(itemRow('Helm'));
    await settle();

    await deleteShown();
    await closed();

    expect(rowTitles()).toEqual(['Tarte tatin', 'Vélo']);
    await showCards();
    expect([cardShown(), place()]).toEqual(['Vélo', '2 sur 2']);
  });

  test('An item laid aside then deleted no longer waits', async () => {
    const app = await show('Helm');
    serverAnswers(app, 'DELETE', writeAnswers.noContent());
    await pressCard('Plus tard');
    expect(screenText()).toContain("Une fiche t'attend");
    await showAll();
    await press(itemRow('Helm'));
    await settle();

    await deleteShown();
    await closed();
    await showCards();

    expect(inReview().getByText('Tout est vu')).toBeVisible();
    expect(screenText()).not.toContain("fiche t'attend");
  });

  test('A deletion refused keeps the card', async () => {
    const app = await show('Helm', 'Tarte tatin', 'Vélo');
    serverAnswers(app, 'DELETE', writeAnswers.problem(500));
    await openCard();

    await deleteShown();
    await settle();
    expect(alertsShown()).toHaveLength(2);
    expect(app.pathname()).not.toBe('/review');
    await goBack();
    await closed();

    expect([cardShown(), place()]).toEqual(['Helm', '1 sur 3']);
  });

  test('Réanalyser cette nuit takes the card out of the review', async () => {
    const app = await show('Helm', 'Tarte tatin', 'Vélo');
    serverAnswers(app, 'POST', writeAnswers.ok({}));
    const front = String(
      inDeck()
        .getAllByTestId(/^card:item:/)
        .at(-1)?.props.testID,
    );
    await openCard();

    await chooseFromMenu('Réanalyser cette nuit');
    await closed();

    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '1 sur 2']);
    expect(toastText()).toBe('Analyse cette nuit. Elle reviendra demain.');
    expect(sentWrites(app).map(([method, path]) => `${method} ${path}`)).toEqual([
      `POST /api/items/${front.replace('card:item:', '')}/retry`,
    ]);
    await showAll();
    expect(rowTitles()).toEqual(['Tarte tatin', 'Vélo']);
  });

  test.each(['Plus tard', 'Bien rangé'])(
    'accepted under the sheet of « Corriger », the analysis wins over %s',
    async (gesture) => {
      const app = await show('Helm', 'Tarte tatin', 'Vélo');
      await openCard();
      const accept = await askTonight(app);
      await pressBar('Corriger');
      expect(app.pathname()).toMatch(/^\/filing\//);
      await accept();
      await press(screen.getByRole('button', { name: 'Annuler' }));
      await settle();
      // It was not the screen shown: it did not close.
      expect(app.pathname()).toMatch(/^\/item\//);

      await pressBar(gesture);
      await closed();

      expect([cardShown(), place()]).toEqual(['Tarte tatin', '1 sur 2']);
      expect(toastText()).toBe('Analyse cette nuit. Elle reviendra demain.');
      await showAll();
      expect(rowTitles()).toEqual(['Tarte tatin', 'Vélo']);
    },
  );

  test('accepted while the fiche closes by itself, the card waits for the end too', async () => {
    const app = await show('Helm', 'Tarte tatin', 'Vélo');
    await openCard();
    const accept = await askTonight(app);
    await goBack();
    expect(app.pathname()).toBe('/review');

    await accept();
    expect([cardShown(), toastText()]).toEqual(['Helm', null]);

    await endTransition();
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '1 sur 2']);
  });

  test('accepted once the fiche is closed, the card leaves at once', async () => {
    const app = await show('Helm', 'Tarte tatin', 'Vélo');
    await openCard();
    const accept = await askTonight(app);
    await goBack();
    await closed();
    expect(cardShown()).toBe('Helm');

    await accept();
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '1 sur 2']);

    // iOS says nothing of the next one.
    await openCard();
    const again = await askTonight(app);
    await goBack();
    await settle(1_000);
    await again();
    expect([cardShown(), place()]).toEqual(['Vélo', '1 sur 1']);
  });

  test('« Cette nuit » after a changed note takes the card out too', async () => {
    const app = await show('Helm', 'Tarte tatin', 'Vélo');
    await openCard();
    const id = app.pathname().replace('/item/', '');
    app.writes.fallback = ({ body }) =>
      writeAnswers.ok({ ...filed('Helm'), id, ...(body as object | null) });

    await chooseFromMenu('Ma note');
    await fireEvent.changeText(screen.getByLabelText('Ma note'), 'cherche le prix');
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();
    await pressAlertButton('Cette nuit');
    await closed();

    expect(sentWrites(app).map(([method, path]) => `${method} ${path}`)).toEqual([
      `PATCH /api/items/${id}`,
      `POST /api/items/${id}/retry`,
    ]);
    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '1 sur 2']);
    expect(toastText()).toBe('Analyse cette nuit. Elle reviendra demain.');
  });

  test('The only item of a review deleted leaves the last page', async () => {
    const app = await show('Helm');
    serverAnswers(app, 'DELETE', writeAnswers.noContent());
    await openCard();

    await deleteShown();
    await closed();

    expect(inReview().getByText('Tout est vu')).toBeVisible();
    expect(screenText()).not.toContain('Rien de neuf');
    serverAnswers(app, 'POST', writeAnswers.ok({}));
    await settle(3_000);
    await press(bottomDone()!);
    expect(sentWrites(app).at(-1)?.slice(0, 2)).toEqual(['POST', '/api/review/done']);
  });
});

describe('Where a card that leaves the pile goes', () => {
  const { width, height } = Dimensions.get('window');

  test('laid aside, it goes up', async () => {
    await show('Helm');
    await pressCard('Plus tard');

    expect(goesOut()).toEqual({ x: 0, y: -height, scale: 0.9 });
  });

  test('to be analysed again, it goes up to the right, smaller', async () => {
    const app = await show('Helm', 'Tarte tatin');
    serverAnswers(app, 'POST', writeAnswers.ok({}));
    await openCard();
    await chooseFromMenu('Réanalyser cette nuit');
    await closed();

    expect(goesOut()).toEqual({ x: 0.3 * width, y: -height, scale: 0.6 });
  });

  test('deleted, it dissolves where it is', async () => {
    const app = await show('Helm', 'Tarte tatin');
    serverAnswers(app, 'DELETE', writeAnswers.noContent());
    await openCard();
    await deleteShown();
    await closed();

    expect(goesOut()).toEqual({ x: 0, y: 40, scale: 0.72, dissolves: true });
  });
});
