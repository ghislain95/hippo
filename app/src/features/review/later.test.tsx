// « Plus tard » under the card of an item (RG-148, review-later): it goes to the bottom of the pile, then
// waits for the last page. On the app's real routes and a real copy; what moves is proven in
// `stepsAside.test.tsx` and on the brick.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import { pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { openReview } from '@/testing/openReview';
import {
  allTexts,
  goBack,
  press,
  screenText,
  setSafeArea,
  settle,
  textOf,
  type App,
} from '@/testing/renderApp';
import { aReview, type Review } from '@/testing/review';

import {
  at,
  cardShown,
  copyWithBlock,
  inReview,
  itemCard,
  place,
  pressCard,
  proposalOrder,
  requested,
  rowTitles,
  sentWrites,
  showAll,
  showCards,
  showReview,
  today,
} from './__fixtures__/review';

const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

const [TECH, KUBERNETES] = [3, 7];
const filed = (title: string): Item =>
  anItem({
    title,
    status: 'analyzed',
    category_id: TECH,
    analyzed_at: at('02:00'),
    updated_at: at('02:00'),
  });
const kubernetes = () => aCategory(KUBERNETES, 'Kubernetes', { status: 'proposed', item_count: 1 });

/** The app on the review of items of these titles, after `answer`'s proposals. */
function show(titles: string[], answer: Partial<Omit<Review, 'items'>> = {}): Promise<App> {
  const items = titles.map(filed);
  return showReview(aReview({ items, ...answer }), {
    content: copyWithBlock({ categories: [aCategory(TECH, 'Tech'), kubernetes()], items }),
  });
}

const THREE = ['Helm', 'Tarte tatin', 'Vélo'];
const MARK = 'Remise à plus tard';
/** The card in front says that it was put off, on it and to VoiceOver. */
const isMarked = () => {
  const said = /remise à plus tard/.test(String(itemCard()?.props.accessibilityLabel));
  expect(within(itemCard()!).queryByText(MARK) !== null).toBe(said);
  return said;
};
const hidden = { includeHiddenElements: true };
/** The screen measured as iOS does, for the row of categories to have its room. */
async function layOutDeck(): Promise<void> {
  await setSafeArea({ bottom: 34, height: window.height });
  await fireEvent(screen.getByTestId('card-deck', hidden), 'layout', {
    nativeEvent: { layout: { x: 0, y: 100, width: window.width, height: 800 } },
  });
}
/** How many cards each category of the row received. */
const tiles = () =>
  within(screen.getByTestId('category-dock', hidden))
    .queryAllByTestId('dock-count', hidden)
    .map((count) => textOf(allTexts(count)[0]!));
const button = (name: string) => today().queryByRole('button', { name });
/** What is said on the last page: its lines, its buttons included. */
const lastPageSays = () => screenText(screen.getByTestId('review-screen'));

describe('Plus tard sends the card of an item to the bottom of the pile', () => {
  test('A card put off comes back after the others', async () => {
    const app = await show(THREE);
    expect([cardShown(), place()]).toEqual(['Helm', '1 sur 3']);

    await pressCard('Plus tard');
    expect([cardShown(), place(), isMarked()]).toEqual(['Tarte tatin', '1 sur 3', false]);
    await pressCard('Bien rangé');
    expect([cardShown(), place(), isMarked()]).toEqual(['Vélo', '2 sur 3', false]);
    await pressCard('Bien rangé');
    expect([cardShown(), place(), isMarked()]).toEqual(['Helm', '3 sur 3', true]);

    expect(sentWrites(app)).toEqual([]);
    expect(requested(app)).toEqual([['GET', '/api/review']]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('Annuler of the message brings the card put off back', async () => {
    await show(THREE);
    await pressCard('Plus tard');
    expect([cardShown(), toastText()]).toEqual(['Tarte tatin', 'Remise en bas de la pile.']);
    // The second of a double touch does nothing.
    await settle(500);

    await pressUndo();

    expect([cardShown(), place(), isMarked()]).toEqual(['Helm', '1 sur 3', false]);
    expect(toastText()).toBeNull();
    expect(button('Précédente')).toBeDisabled();
  });

  test('The message of a card put off leaves with the next gesture', async () => {
    await show(THREE);
    await pressCard('Plus tard');
    expect(toastText()).toBe('Remise en bas de la pile.');

    await pressCard('Bien rangé');

    expect(toastText()).toBeNull();
  });

  test('the message of a card put off leaves with the review', async () => {
    await show(THREE);
    await pressCard('Plus tard');
    await goBack();

    expect(toastText()).toBeNull();
  });

  test('the message of a card put off leaves with the cards, its « Annuler » being unseen', async () => {
    const app = await show(THREE);
    await pressCard('Plus tard');
    expect(toastText()).toBe('Remise en bas de la pile.');
    await press(itemCard()!);
    await settle();
    expect(app.pathname()).toMatch(/^\/item\//);
    expect(toastText()).toBeNull();
    await goBack();
    await settle(1_000);
    expect([cardShown(), toastText()]).toEqual(['Tarte tatin', null]);

    await pressCard('Plus tard');
    expect(toastText()).toBe('Remise en bas de la pile.');
    await showAll();
    expect(toastText()).toBeNull();
    await showCards();
    expect([cardShown(), toastText()]).toEqual(['Vélo', null]);
  });

  test('A card put off is passed as any other', async () => {
    await setFontScale(1);
    await show(['Helm', 'Tarte tatin']);
    await layOutDeck();
    await pressCard('Plus tard');
    await settle(1_100);
    expect(tiles()).toEqual([]);
    await pressCard('Bien rangé');
    await settle();
    expect([cardShown(), tiles()]).toEqual(['Helm', ['1']]);

    await pressCard('Bien rangé');
    await settle();

    expect(tiles()).toEqual(['2']);
    expect(inReview().getByText('Tout est vu')).toBeVisible();
  });

  test('The three gestures stand under the card of an item', async () => {
    await setFontScale(1);
    await show(['Helm'], { proposed_categories: [kubernetes()] });
    const bar = () => within(screen.getByTestId('review-bar'));
    const words = () => allTexts(screen.getByTestId('review-bar')).map(textOf).filter(Boolean);
    const icons = () =>
      screen
        .getByTestId('review-bar')
        .queryAll((node) => /SymbolModule/.test(node.type))
        .map(({ props }) => props.name);
    expect(proposalOrder()).toEqual([`proposal:category:${KUBERNETES}`]);
    expect([words(), icons()]).toEqual([['Plus tard'], ['clock']]);

    await pressCard('Plus tard');

    expect(cardShown()).toBe('Helm');
    expect(words()).toEqual(['Plus tard', 'Corriger', 'Bien rangé']);
    expect(icons()).toEqual(['clock', 'pencil', 'checkmark']);
    // The first two are in one pill.
    const [pill] = bar().getAllByTestId('glass');
    expect(within(pill!).getAllByRole('button')).toHaveLength(2);
  });
});

describe('What was put off twice waits for the last page, which offers to keep it', () => {
  test('A card put off twice is laid aside', async () => {
    await show(['Helm', 'Tarte tatin']);
    await pressCard('Plus tard');
    await pressCard('Bien rangé');
    expect([cardShown(), isMarked()]).toEqual(['Helm', true]);

    await pressCard('Plus tard');

    expect(cardShown()).toBeNull();
    const says = lastPageSays();
    expect(says).toContain("Une fiche t'attend");
    expect(says).toContain(
      'Elle reste dans la revue. Demain, tu la retrouves avec celles de la nuit.',
    );
    expect(says).not.toMatch(/Tout est vu|Terminer la revue|Tout est juste/);
    expect(button('Garder pour demain')).toBeVisible();
    expect(button('Terminer quand même')).toBeVisible();
    // The page says it.
    expect(toastText()).toBeNull();
  });

  test('The only card left is laid aside at once', async () => {
    await show(['Helm']);
    await pressCard('Plus tard');

    expect(inReview().getByText("Une fiche t'attend")).toBeVisible();
  });

  test('Two cards laid aside are counted', async () => {
    await show(['Vélo', 'Helm', 'Tarte tatin'], { proposed_categories: [kubernetes()] });
    await pressCard('Plus tard');
    expect(cardShown()).toBe('Vélo');
    await pressCard('Bien rangé');
    await pressCard('Plus tard');
    await pressCard('Plus tard');
    expect([cardShown(), isMarked()]).toEqual(['Helm', true]);

    await pressCard('Plus tard');
    expect(toastText()).toBe("Mise de côté jusqu'à la fin.");
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '3 sur 4']);
    await pressCard('Plus tard');
    expect(toastText()).toBeNull();

    const says = lastPageSays();
    expect(says).toContain("2 fiches t'attendent");
    expect(says).toContain(
      'Elles restent dans la revue. Demain, tu les retrouves avec celles de la nuit.',
    );
    expect(says).toContain('1 proposition non traitée reviendra à la prochaine revue.');
  });

  test('Garder pour demain leaves the review as it is', async () => {
    const items = THREE.map(filed);
    const answer = aReview({ items });
    const app = await showReview(answer, {
      content: copyWithBlock({ categories: [aCategory(TECH, 'Tech')], items }),
    });
    await pressCard('Bien rangé');
    await pressCard('Bien rangé');
    await pressCard('Plus tard');

    await press(button('Garder pour demain')!);
    await settle();
    expect(app.pathname()).toBe('/');
    expect(today().getByRole('button', { name: /^Faire la revue/ })).toBeVisible();
    expect(sentWrites(app)).toEqual([]);

    app.writes.answer(writeAnswers.ok(answer));
    await openReview();
    expect([cardShown(), place()]).toEqual(['Vélo', '3 sur 3']);
  });

  test('Terminer quand même completes the review', async () => {
    const app = await show(['Helm'], { reviewed_until: '2026-12-07T02:05:00Z' });
    await pressCard('Plus tard');
    app.writes.answer(writeAnswers.ok({ hundred: null }));

    await press(button('Terminer quand même')!);
    await settle();

    expect(sentWrites(app)).toEqual([
      ['POST', '/api/review/done', { reviewed_until: '2026-12-07T02:05:00Z' }],
    ]);
    expect(app.pathname()).toBe('/');
  });

  test('The list holds what was laid aside', async () => {
    await show(['Helm']);
    await pressCard('Plus tard');

    await showAll();
    expect(rowTitles()).toEqual(['Helm']);
    await showCards();

    expect(inReview().getByText("Une fiche t'attend")).toBeVisible();
  });
});

describe('The card before comes back', () => {
  test('Précédente brings back a card put off', async () => {
    await show(THREE);
    await pressCard('Plus tard');

    await pressCard('Précédente');

    expect([cardShown(), place(), isMarked()]).toEqual(['Helm', '1 sur 3', false]);
    expect(button('Précédente')).toBeDisabled();
    await pressCard('Bien rangé');
    expect(cardShown()).toBe('Tarte tatin');
  });

  test('Précédente brings back a card laid aside', async () => {
    await setFontScale(1);
    await show(['Helm']);
    await pressCard('Plus tard');
    await settle(3_000);
    expect(screen.getByTestId('review-night')).toBeVisible();
    expect(inReview().getByText("Une fiche t'attend")).toBeVisible();

    await pressCard('Précédente');
    expect([cardShown(), place()]).toEqual(['Helm', '1 sur 1']);
    await settle(3_000);

    expect(screen.queryByTestId('review-night')).toBeNull();
    expect(cardShown()).toBe('Helm');
  });
});
