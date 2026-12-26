// « Retirer » an answer to a request of the note (RG-102, RG-158, capture-note design D17, D22): with
// the network only, after a question, one answer at a time. On the app's real routes; the tools and
// what is said of them are invented.
import { AccessibilityInfo } from 'react-native';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import {
  aComparison,
  aSearch,
  aWebSupplement,
  lastPage,
  type Item,
  type NoteRequest,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  inTop,
  press,
  pressAlertButton,
  settle,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

const SEARCHED = 'Cherché à ta demande';
const COMPARED = 'Comparé à ta demande';
const SENTENCE = 'Trivio est gratuit.';
const NO_ANSWER = 'Retrait impossible : serveur injoignable. Réessaie avec le réseau.';
const NEEDS_NETWORK = 'Disponible avec le réseau';
const REMOVED = 'La réponse est retirée';

const fiche = () => within(inTop('library').getByTestId('fiche-scroll'));
const removeSearch = () =>
  fiche().getByRole('button', { name: 'Retirer la réponse à ta recherche' });
const removeComparison = () => fiche().getByRole('button', { name: 'Retirer la comparaison' });

const anItemRead = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Installer Fictor',
    read_status: 'read',
    read_progress: 1,
    ...overrides,
  });
const rows = [{ aspect: 'Prix', here: '12 € par mois', other: '' }];
/** An item with both answers, and the fiche it is compared with. */
function answered(search: NoteRequest = aSearch()): [Item, Item] {
  const other = anItemRead({ title: 'Parlotte, dictée vocale' });
  const requests = [search, aComparison([{ item_id: other.id, rows }])];
  return [anItemRead({ requests }), other];
}

const offline: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

const removals = (app: App) =>
  app.writes.requests
    .filter(({ method }) => method === 'DELETE')
    .map(({ path, query }) => [path, query]);
/** The answers of the builders were given then. */
const AT = { answered_at: '2026-12-26T09:00:00Z' };
const alertTitles = () => alertsShown().map(({ title }) => title);
const saidLast = () =>
  jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.at(-1)?.[0];

async function remove(button: () => ReturnType<typeof removeSearch>, answer = 'Retirer') {
  await press(button());
  await pressAlertButton(answer);
  await settle();
}

beforeEach(() => jest.mocked(AccessibilityInfo.announceForAccessibility).mockClear());
afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('An answer is removed from the fiche, with the network', () => {
  test.each([204, 404])('A confirmed removal takes the answer away (%d)', async (status) => {
    const [item, other] = answered();
    const app = await openFiche([item, other]);
    app.writes.answer(status === 204 ? writeAnswers.noContent() : writeAnswers.problem(404));
    // The sync after it never ends: the copy still holds the answer.
    app.server.answer(answers.never());
    const syncs = app.server.requests.length;

    await press(removeSearch());
    const [alert] = alertsShown();
    expect(alert).toEqual(
      expect.objectContaining({
        title: 'Retirer cette réponse ?',
        message:
          'La fiche et ta note restent. Hippo ne refera pas cette demande tant que ta note la pose avec les mêmes mots.',
      }),
    );
    expect(alert?.buttons.map(({ text, style }) => [text, style])).toEqual([
      ['Annuler', 'cancel'],
      ['Retirer', 'destructive'],
    ]);
    expect(removals(app)).toEqual([]);
    await pressAlertButton('Retirer');
    await settle();

    expect(removals(app)).toEqual([[`/api/items/${item.id}/requests/web`, AT]]);
    expect(fiche().queryByText(SEARCHED)).toBeNull();
    expect(fiche().getByText(COMPARED)).toBeVisible();
    expect(fiche().getByText('12 € par mois')).toBeVisible();
    // The confirmation alone; a sync is asked.
    expect(alertsShown()).toHaveLength(1);
    expect(app.server.requests).toHaveLength(syncs + 1);
    // The block is gone: VoiceOver is told, it has nowhere to go.
    expect(saidLast()).toBe(REMOVED);
  });

  test('the comparison is removed alone too', async () => {
    const [item, other] = answered();
    const app = await openFiche([item, other]);
    app.writes.answer(writeAnswers.noContent());
    app.server.answer(answers.never());

    await remove(removeComparison);

    expect(removals(app)).toEqual([[`/api/items/${item.id}/requests/compare`, AT]]);
    expect(fiche().queryByText(COMPARED)).toBeNull();
    expect(fiche().getByText(SENTENCE)).toBeVisible();
    expect(saidLast()).toBe(REMOVED);
  });

  test('Annuler keeps the answer', async () => {
    const app = await openFiche(answered());

    await remove(removeSearch, 'Annuler');

    expect(app.writes.requests).toEqual([]);
    expect(fiche().getByText(SENTENCE)).toBeVisible();
  });

  test('A removal of an answer without network', async () => {
    const app = await openFiche(answered());
    app.writes.answer(writeAnswers.noAnswer());

    await remove(removeSearch);

    expect(alertTitles().at(-1)).toBe(NO_ANSWER);
    expect(fiche().getByText(SENTENCE)).toBeVisible();
    expect(removeSearch()).toBeEnabled();

    await openFiche(answered(), offline);
    for (const button of [removeSearch(), removeComparison()]) {
      expect(button).toBeDisabled();
      expect(within(button).getByText(NEEDS_NETWORK)).toBeVisible();
      expect(button.props.accessibilityHint).toBe(NEEDS_NETWORK);
    }
    expect(fiche().getByText(SENTENCE)).toBeVisible();
  });

  test('A request that waits has nothing to remove', async () => {
    const waiting = { state: 'waiting', answer: null } as const;
    const requests = [aSearch(waiting), aComparison([], waiting)];
    await openFiche([anItemRead({ requests })]);

    expect(fiche().getByText(SEARCHED)).toBeVisible();
    expect(fiche().getByText(COMPARED)).toBeVisible();
    expect(fiche().queryByText('Retirer')).toBeNull();
  });

  test('the request that waits beside the answer stays, without the button', async () => {
    const asked = 'Quelle est la licence de Trivio ?';
    const app = await openFiche(answered(aSearch({ state: 'waiting', asked })));
    app.writes.answer(writeAnswers.noContent());
    app.server.answer(answers.never());

    await remove(removeSearch);

    expect(fiche().queryByText(SENTENCE)).toBeNull();
    expect(fiche().getByText(asked)).toBeVisible();
    expect(fiche().getByText(/^Hippo cherche/)).toBeVisible();
    expect(fiche().queryByRole('button', { name: 'Retirer la réponse à ta recherche' })).toBeNull();
    expect(saidLast()).toBe(REMOVED);
  });

  test('An answer that came meanwhile is not removed', async () => {
    const [item, other] = answered();
    const app = await openFiche([item, other]);
    const { answer } = aSearch();
    const later = aSearch({ answer: { ...answer!, answered_at: '2026-12-27T09:00:00Z' } });
    app.writes.answer(writeAnswers.problem(404));
    app.server.answer(answers.page(lastPage({ items: [{ ...item, requests: [later] }] }, 'T2')));

    await remove(removeSearch);

    // The one that was read, not the one the server holds: this one is shown.
    expect(removals(app)).toEqual([[`/api/items/${item.id}/requests/web`, AT]]);
    expect(fiche().getByText("Recherché et écrit par l'IA le 27 décembre 2026")).toBeVisible();
    expect(fiche().getByText(SENTENCE)).toBeVisible();
  });

  test('The request for the words of a removed answer leaves with it', async () => {
    const app = await openFiche(answered(aSearch({ state: 'waiting' })));
    expect(fiche().getByText(/^Hippo cherche/)).toBeVisible();
    app.writes.answer(writeAnswers.noContent());
    app.server.answer(answers.never());

    await remove(removeSearch);

    expect(fiche().queryByText(SEARCHED)).toBeNull();
    expect(fiche().queryByText(/^Hippo cherche/)).toBeNull();
    expect(saidLast()).toBe(REMOVED);
  });

  test('a new answer, asked with other words, is shown after a removal', async () => {
    const [item, other] = answered();
    const app = await openFiche([item, other]);
    app.writes.answer(writeAnswers.noContent());
    await remove(removeSearch);
    expect(fiche().queryByText(SEARCHED)).toBeNull();

    const { answer } = aSearch();
    const later = aSearch({
      answer: { ...answer!, asked: 'Quel prix ?', answered_at: '2026-12-28T09:00:00Z' },
    });
    await app.syncs({ items: [{ ...item, requests: [later] }] });

    expect(fiche().getByText('Quel prix ?')).toBeVisible();
    expect(fiche().getByText(SENTENCE)).toBeVisible();
  });

  test('an answer that a sync takes away is not said', async () => {
    const [item, other] = answered();
    const app = await openFiche([item, other]);

    await app.syncs({ items: [{ ...item, requests: [] }] });

    expect(fiche().queryByText(SEARCHED)).toBeNull();
    expect(jest.mocked(AccessibilityInfo.announceForAccessibility)).not.toHaveBeenCalled();
  });

  test('while one is awaited, it says so beside its button and no other removal leaves', async () => {
    const [item, other] = answered();
    const app = await openFiche([{ ...item, web_supplement: aWebSupplement() }, other]);
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await remove(removeSearch);

    expect(fiche().getAllByText('Envoi au serveur…')).toHaveLength(1);
    const supplement = fiche().getByRole('button', {
      name: 'Retirer ce qui a été trouvé sur le web',
    });
    for (const button of [removeSearch(), removeComparison(), supplement]) {
      expect(button).toBeDisabled();
    }
    held.release(writeAnswers.noContent());
    await settle();
    expect(removeComparison()).toBeEnabled();
  });
});
