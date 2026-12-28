// The whole fiche from a card of the review, and « Corriger » and « Bien rangé » at its bottom
// (RG-148, review-deck design D6, D7), on the app's real routes. The native zoom of the link is
// replaced by the ordinary push in jest (`renderApp`), which starts at an accessibility text size.
import { router } from 'expo-router';
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import {
  ficheLines,
  genericExample,
  noteExample,
  placeExample,
  recipeExample,
  resourceExample,
  techArticleFiche,
  tipExample,
  tutorialFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { giveType, save, takeOut } from '@/features/classification/sheet/__fixtures__/filingSheet';
import { toastBottom, toastText } from '@/features/edition/__fixtures__/edition';
import {
  aCategory,
  aContentType,
  anItem,
  lastPage,
  type Item,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { openReview } from '@/testing/openReview';
import {
  headerTitles,
  alertsShown,
  allTexts,
  chooseFromMenu,
  endTransition,
  goBack,
  ficheProgress,
  inLibraryList,
  layOutFiche,
  openList,
  press,
  pressTab,
  renderApp,
  screenText,
  scrollFiche,
  setSafeArea,
  settle,
  shownTab,
  styleOf,
  type App,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import tokens from '@/ui/theme/tokens.json';

import {
  at,
  cardShown,
  copyWithBlock,
  headerDone,
  inDeck,
  itemCard,
  itemRow,
  MONDAY,
  passAll,
  place,
  pressCard,
  requested,
  sentWrites,
  showAll,
  showReview,
  today,
} from './__fixtures__/review';
import { announcePassed } from './passedEvents';

const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

const CUISINE = 9;
const names: PageContent = {
  categories: [aCategory(CUISINE, 'Cuisine')],
  contentTypes: [
    aContentType('tutorial', 'Tuto'),
    aContentType('tech_article', 'Article technique'),
  ],
};
const filed = (title: string, overrides: Partial<Item> = {}) =>
  anItem({
    title,
    status: 'analyzed',
    category_id: CUISINE,
    content_type: 'tutorial',
    analyzed_at: at('02:00'),
    fiche: tutorialFiche(),
    ...overrides,
  });

/** The app on the review of `items`, the copy holding `held`. */
const showItems = (items: Item[], held: Item[] = items): Promise<App> =>
  showReview(aReview({ items }), { content: copyWithBlock({ ...names, items: held }) });

async function openCard(): Promise<void> {
  const card = itemCard();
  if (card === null) {
    throw new Error('No card of an item is shown');
  }
  await press(card);
  await settle();
}
const bar = () => screen.queryByTestId('fiche-review-bar');
const pressBar = async (label: string) => {
  await press(within(screen.getByTestId('fiche-review-bar')).getByRole('button', { name: label }));
  await settle();
  await endTransition();
};
const barButton = (name: string) =>
  within(screen.getByTestId('fiche-review-bar')).getByRole('button', { name });
/** Presses made before the screen drew anything of the first one, as a quick finger does. */
const pressTwice = (button: ReturnType<typeof barButton>) =>
  act(async () => {
    button.props.onClick({ nativeEvent: {} });
    button.props.onClick({ nativeEvent: {} });
  });
const reads = (app: App) => requested(app).filter(([method]) => method === 'GET');

describe('Touching a card opens the whole fiche and comes back to the same card', () => {
  test('Going back from the fiche shows the same card', async () => {
    const items = ['A', 'B', 'C', 'D'].map((title) => filed(title));
    const app = await showItems(items);
    await pressCard('Bien rangé');
    await pressCard('Bien rangé');
    expect(place()).toBe('3 sur 4');

    await openCard();
    expect(app.pathname()).toBe(`/item/${items[2]!.id}`);
    expect(shownTab()).toBe('today');
    expect(screen.getByTestId('fiche-template')).toBeVisible();
    await goBack();
    await settle();

    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['C', '3 sur 4']);
    expect(reads(app)).toEqual([['GET', '/api/review']]);
  });

  test('The next touch opens the fiche of the next card', async () => {
    const [helm, tatin] = [filed('Helm'), filed('Tarte tatin')];
    const app = await showItems([helm, tatin]);

    await openCard();
    await pressBar('Bien rangé');
    await openCard();

    expect(app.pathname()).toBe(`/item/${tatin.id}`);
  });
});

describe('A fiche opened from a card of the review can be settled there', () => {
  test('Bien rangé in the fiche closes it and passes the card', async () => {
    const app = await showItems([filed('Helm'), filed('Tarte tatin')]);
    await openCard();

    await pressBar('Bien rangé');

    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
    expect(sentWrites(app).map(([, path]) => path)).not.toContain('/api/review/done');
  });

  test('two presses on Bien rangé pass one card and stay on the review', async () => {
    const app = await showItems([filed('A'), filed('B'), filed('C')]);
    await openCard();

    await pressTwice(barButton('Bien rangé'));
    await settle();
    await endTransition();

    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['B', '2 sur 3']);
  });

  test('Corriger in the fiche opens the sheet and keeps the fiche', async () => {
    const helm = filed('Helm');
    const app = await showItems([helm, filed('Tarte tatin')]);
    const corrected = { ...helm, content_type: 'tech_article' };
    app.writes.fallback = () => writeAnswers.ok(corrected);
    app.server.fallback = () =>
      answers.page(lastPage({ items: [corrected], lastReviewAt: '2026-12-04T07:12:00Z' }, 'T5'));
    await openCard();

    await pressBar('Corriger');
    expect(app.pathname()).toBe(`/filing/${helm.id}`);
    expect(headerTitles()).toContain('Corriger');
    await giveType('Article technique');
    await save();

    expect(app.pathname()).toBe(`/item/${helm.id}`);
    expect(within(screen.getByTestId('fiche-header')).getByText(/Article technique/)).toBeVisible();
    for (const name of ['Plus tard', 'Corriger', 'Bien rangé']) {
      expect(within(bar()!).getByRole('button', { name })).toBeVisible();
    }
    await goBack();
    await settle();
    expect(cardShown()).toBe('Helm');
    expect(within(itemCard()!).getByText(/Article technique/)).toBeVisible();
  });

  test('Plus tard in the fiche closes it and puts the card off', async () => {
    const app = await showItems([filed('Helm'), filed('Tarte tatin')]);
    await openCard();

    await press(barButton('Plus tard'));
    await settle();
    // The review has the focus as the fiche starts to close.
    expect(app.pathname()).toBe('/review');
    expect([cardShown(), toastText()]).toEqual(['Helm', null]);
    await endTransition();

    expect([cardShown(), place()]).toEqual(['Tarte tatin', '1 sur 2']);
    expect(toastText()).toBe('Remise en bas de la pile.');
  });

  test('A fiche to be analysed again tonight closes only over its card', async () => {
    const helm = filed('Helm', { read_status: 'read' });
    const app = await renderApp({
      now: MONDAY,
      content: copyWithBlock({ ...names, items: [helm, filed('Tarte tatin')] }),
      writes: (writes) => {
        writes.fallback = ({ path }) =>
          writeAnswers.ok(path === '/api/review' ? aReview({ items: [helm] }) : helm);
      },
    });
    await openReview();
    await openCard();
    expect(app.pathname()).toBe(`/item/${helm.id}`);
    await chooseFromMenu('Réanalyser cette nuit');
    await settle();
    expect(app.pathname()).toBe('/review');
    await endTransition();
    await goBack();

    await openList({ kind: 'all' });
    await press(inLibraryList().getByRole('button', { name: /^Helm/ }));
    await settle();
    await chooseFromMenu('Réanalyser cette nuit');
    await settle(1_000);
    expect(sentWrites(app).filter(([, path]) => path.endsWith('/retry'))).toHaveLength(2);
    expect(app.pathname()).toBe(`/item/${helm.id}`);
  });

  test('Bien rangé pressed while Corriger opens does nothing, and answers once it is closed', async () => {
    const helm = filed('Helm');
    const app = await showItems([helm, filed('Tarte tatin')]);
    await openCard();
    const pass = barButton('Bien rangé');
    await pressBar('Corriger');

    await press(pass);
    await settle();
    expect(app.pathname()).toBe(`/filing/${helm.id}`);
    expect(headerTitles()).toContain('Corriger');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(app.pathname()).toBe(`/item/${helm.id}`);
    await pressBar('Bien rangé');

    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('Two presses on Corriger open one sheet', async () => {
    const helm = filed('Helm');
    const app = await showItems([helm]);

    await pressTwice(today().getByRole('button', { name: 'Corriger' }));
    await settle();
    expect(app.pathname()).toBe(`/filing/${helm.id}`);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(app.pathname()).toBe('/review');

    await openCard();
    await pressTwice(barButton('Corriger'));
    await settle();
    expect(app.pathname()).toBe(`/filing/${helm.id}`);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(app.pathname()).toBe(`/item/${helm.id}`);
  });

  // RG-76: a fiche whose end shows without scrolling is read once it is left.
  test('Corriger in a short fiche does not mark it as read, going back does', async () => {
    const helm = filed('Helm', { read_status: 'to_read' });
    const app = await showItems([helm]);
    app.writes.fallback = () => writeAnswers.ok(helm);
    const positions = () =>
      sentWrites(app)
        .filter(([, path]) => path === `/api/items/${helm.id}/progress`)
        .map(([, , body]) => (body as { read_progress: number }).read_progress);
    await openCard();
    await layOutFiche({ templateBottom: 300, height: 800 });

    await pressBar('Corriger');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(positions()).toEqual([0]);

    await pressBar('Bien rangé');
    expect(positions()).toEqual([0, 1]);
  });

  test('The card leaves once the fiche is closed', async () => {
    const [helm, tatin] = [filed('Helm'), filed('Tarte tatin')];
    const app = await showItems([helm, tatin]);
    await openCard();
    await press(barButton('Bien rangé'));
    await settle(300);
    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['Helm', '1 sur 2']);

    await endTransition();

    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
    // Once: nothing is left to pass.
    await settle(2_000);
    await endTransition();
    expect(cardShown()).toBe('Tarte tatin');
  });

  test('the card leaves all the same when iOS never tells the end of the closing', async () => {
    const [helm, tatin] = [filed('Helm'), filed('Tarte tatin')];
    await showItems([helm, tatin]);
    await openCard();
    await press(barButton('Bien rangé'));
    await settle(600);
    expect(cardShown()).toBe('Helm');

    await settle(400);

    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('left again before the end of the closing, the review still passes the card', async () => {
    const [helm, tatin] = [filed('Helm'), filed('Tarte tatin')];
    await showItems([helm, tatin]);
    await openCard();
    await press(barButton('Bien rangé'));
    await act(async () =>
      router.push({ pathname: '/item/[id]', params: { id: tatin.id, from: 'review' } }),
    );
    await settle(2_000);
    await goBack();
    await endTransition();

    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('a card called back does not leave again by itself when its fiche is opened and left', async () => {
    await showItems([filed('Helm'), filed('Tarte tatin')]);
    await openCard();
    await pressBar('Bien rangé');
    expect(cardShown()).toBe('Tarte tatin');
    await pressCard('Précédente');

    await openCard();
    await goBack();
    await endTransition();
    await settle(2_000);

    expect([cardShown(), place()]).toEqual(['Helm', '1 sur 2']);
  });

  test('a card does not leave under its fiche, opened again before the end of the closing', async () => {
    const helm = filed('Helm');
    const app = await showItems([helm, filed('Tarte tatin')]);
    await openCard();
    await press(barButton('Bien rangé'));
    await settle(300);
    await openCard();
    expect(app.pathname()).toBe(`/item/${helm.id}`);

    await settle(2_000);

    const card = screen.queryByTestId(`card:item:${helm.id}`, { includeHiddenElements: true });
    expect(card).toHaveProp('pointerEvents', 'auto');
    // Settled all the same: it leaves once this fiche is closed.
    await goBack();
    await endTransition();
    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('the card is passed once the review is shown again, not under the fiche', async () => {
    const [helm, tatin] = [filed('Helm'), filed('Tarte tatin')];
    await showItems([helm, tatin]);
    await openCard();
    /** The card in front of the review, under the fiche. */
    const under = () =>
      inDeck()
        .getAllByTestId(/^card:/, { includeHiddenElements: true })
        .filter((node) => node.props.pointerEvents === 'auto')
        .map((node) => String(node.props.testID));

    await act(async () => announcePassed(helm.id));
    await settle();
    expect(under()).toEqual([`card:item:${helm.id}`]);
    await goBack();
    await endTransition();

    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
  });

  test('Bien rangé in the fiche of another item leaves the card shown', async () => {
    const [helm, tatin] = [filed('Helm'), filed('Tarte tatin')];
    const app = await showItems([helm, tatin]);
    await act(async () =>
      router.push({ pathname: '/item/[id]', params: { id: tatin.id, from: 'review' } }),
    );
    await settle();
    expect(app.pathname()).toBe(`/item/${tatin.id}`);

    await pressBar('Bien rangé');

    expect([cardShown(), place()]).toEqual(['Helm', '1 sur 2']);
  });

  test('At the largest text sizes the bar ends the fiche instead of covering it', async () => {
    await setFontScale(1);
    await showItems([filed('Helm'), filed('Tarte tatin')]);
    await openCard();
    await setSafeArea({ bottom: 34, height: 874 });
    const inScroll = () => within(screen.getByTestId('fiche-scroll'));
    const freeUnder = () => {
      const { contentContainerStyle } = screen.getByTestId('fiche-scroll').props;
      return Number(styleOf({ props: { style: contentContainerStyle } } as never).paddingBottom);
    };
    // Until it is laid out, the bar counts for the 52 points its buttons are known to have.
    const alone = freeUnder() - 52;
    await fireEvent(bar()!, 'layout', {
      nativeEvent: { layout: { x: 0, y: 620, width: 390, height: 180 } },
    });
    expect(inScroll().queryByTestId('fiche-review-bar')).toBeNull();
    expect(styleOf(bar()!)).toMatchObject({ position: 'absolute' });
    expect(freeUnder()).toBe(alone + 180);

    await setFontScale(1.786);
    expect(inScroll().getByTestId('fiche-review-bar')).toBeVisible();
    expect(styleOf(bar()!).position).toBeUndefined();
    // No bar over the fiche any more: the corner of the button « Sommaire » alone, and its air.
    const button = screen.getByRole('button', { name: /^Sommaire, / });
    expect(freeUnder()).toBe(alone + Number(styleOf(button).height) + 8);
    const lines = screenText(screen.getByTestId('fiche-scroll')).split('\n');
    expect(lines.slice(-3)).toEqual(['Plus tard', 'Corriger', 'Bien rangé']);

    await pressBar('Bien rangé');
    expect(cardShown()).toBe('Tarte tatin');
  });

  test('The table of contents stands beside the bar of the review', async () => {
    await setFontScale(1);
    const headings = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'];
    const fiche = {
      ...genericExample(),
      sections: headings.map((heading) => ({ heading, body: `Le texte de ${heading}.` })),
      key_points: [],
    };
    await showItems([filed('Helm', { fiche: fiche as Item['fiche'] })]);
    await openCard();

    const inBar = within(bar()!);
    expect(screenText(bar()!).split('\n')).toEqual(['Plus tard', 'Corriger', 'Bien rangé']);
    expect(inBar.getAllByRole('button')).toHaveLength(4);
    expect(inBar.getByRole('button', { name: /^Sommaire, 5 sections, / })).toBeVisible();
    // In a row of its own space, and nowhere else on the screen.
    const button = inBar.getByRole('button', { name: /^Sommaire, / });
    expect(styleOf(button).position).toBeUndefined();
    expect(screen.getAllByRole('button', { name: /^Sommaire, / })).toHaveLength(1);

    await press(button);
    expect(within(screen.getByTestId('contents-scroll')).getByText('Cinq')).toBeVisible();
  });

  test('« Bien rangé » is as wide as the pill of the two others, beside the ring too', async () => {
    await setFontScale(1);
    /** How each of the two takes its share of the bar: the pill, then « Bien rangé ». */
    const widths = (testID = 'fiche-review-bar') => {
      const shown = within(screen.getByTestId(testID));
      const [pill] = shown.getAllByTestId('glass');
      expect(within(pill!).getAllByRole('button')).toHaveLength(2);
      return [pill!, shown.getByRole('button', { name: 'Bien rangé' })].map((side) => {
        const { flexBasis, flexGrow, flexShrink } = styleOf(side);
        return { flexBasis, flexGrow, flexShrink };
      });
    };
    const same = { flexBasis: 0, flexGrow: 1, flexShrink: 1 };
    const headed = (...headings: string[]) => ({
      ...genericExample(),
      sections: headings.map((heading) => ({ heading, body: heading })),
      key_points: [],
    });
    await showItems([
      filed('Helm', { fiche: headed('Un') }),
      filed('Kafka', { fiche: headed('Un', 'Deux', 'Trois') }),
    ]);

    await openCard();
    expect(screen.queryByRole('button', { name: /^Sommaire, / })).toBeNull();
    expect(widths()).toEqual([same, same]);
    await pressBar('Bien rangé');
    expect(widths('review-bar')).toEqual([same, same]);

    await openCard();
    expect(screen.getByRole('button', { name: /^Sommaire, 3 sections, / })).toBeVisible();
    expect(widths()).toEqual([same, same]);
  });

  test('the words of the pill stay whole on one line, off its sides, at the largest standard size', async () => {
    await setFontScale(1.353);
    await showItems([filed('Helm')]);
    await openCard();
    for (const word of ['Plus tard', 'Corriger']) {
      const button = within(bar()!).getByRole('button', { name: word });
      expect(Number(styleOf(button).paddingHorizontal)).toBeGreaterThan(0);
      // In proportion to its word: the two get smaller by as much.
      expect(styleOf(button)).toMatchObject({ flexBasis: 'auto', flexGrow: 1, flexShrink: 1 });
      expect(within(button).getByText(word).props).toMatchObject({
        numberOfLines: 1,
        adjustsFontSizeToFit: true,
        minimumFontScale: 0.7,
      });
    }
  });

  test('« Reprendre » stands above the bar of the review', async () => {
    await setFontScale(1);
    await showItems([
      filed('Helm', {
        read_status: 'in_progress',
        read_progress: 0.4,
        read_progress_at: at('03:00'),
      }),
    ]);
    await openCard();
    await setSafeArea({ bottom: 34, height: 874 });
    const footer = () => Number(styleOf(screen.getByTestId('fiche-footer')).bottom);
    // Until the bar is laid out, right above the 52 points its buttons are known to have.
    expect(footer()).toBe(34 + 52 + tokens.spacing.sm);

    await fireEvent(bar()!, 'layout', {
      nativeEvent: { layout: { x: 0, y: 620, width: 390, height: 180 } },
    });

    expect(within(screen.getByTestId('fiche-footer')).getByTestId('fiche-resume')).toBeVisible();
    expect(footer()).toBe(34 + 180 + tokens.spacing.sm);
  });

  test('A fiche opened from elsewhere has no such bar', async () => {
    const helm = filed('Helm');
    const app = await renderApp({
      now: MONDAY,
      content: copyWithBlock({ ...names, items: [helm] }),
      writes: (writes) => {
        // The review, and the position each opening records.
        writes.fallback = ({ path }) =>
          writeAnswers.ok(path === '/api/review' ? aReview({ items: [helm] }) : helm);
      },
    });
    const expectNoBar = () => {
      expect(screen.getByTestId('fiche-template')).toBeVisible();
      expect(bar()).toBeNull();
      expect(screen.queryByText('Bien rangé')).toBeNull();
      expect(screen.queryByText('Plus tard')).toBeNull();
    };

    await press(today().getByRole('button', { name: /^Helm, / }));
    await settle();
    expectNoBar();
    await goBack();

    await openList({ kind: 'all' });
    await press(inLibraryList().getByRole('button', { name: /^Helm/ }));
    await settle();
    expectNoBar();
    await goBack();

    await pressTab('today');
    await openReview();
    await showAll();
    await press(itemRow('Helm'));
    await settle();
    expect(app.pathname()).toBe(`/item/${helm.id}`);
    expectNoBar();
  });

  test.each([
    ['tech_article', techArticleFiche()],
    ['tutorial', tutorialFiche()],
    ['tip', tipExample()],
    ['recipe', recipeExample()],
    ['place', placeExample()],
    ['resource', resourceExample()],
    ['note', noteExample()],
    ['generic', genericExample()],
  ])('The fiche opened from a card is whole: %s', async (_template, fiche) => {
    await showItems([filed('Exemple', { fiche })]);
    const fromCard = await (async () => {
      await openCard();
      const shown = screenText(screen.getByTestId('fiche-template'));
      await goBack();
      return shown;
    })();

    await openList({ kind: 'all' });
    await press(inLibraryList().getByRole('button', { name: /^Exemple/ }));
    await settle();

    expect(fromCard).toBe(screenText(screen.getByTestId('fiche-template')));
    expect(fromCard.split('\n').length).toBeGreaterThan(5);
  });

  test('A message stands above the bar and « Reprendre », then above the bar of the cards', async () => {
    await setFontScale(1);
    const inProgress = { read_status: 'in_progress', read_progress: 0.4 } as const;
    await showItems([
      filed('Helm', { ...inProgress, read_progress_at: at('03:00') }),
      filed('Kafka'),
    ]);
    const layOut = (node: ReturnType<typeof screen.getByTestId>, height: number) =>
      fireEvent(node, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 390, height } } });
    await setSafeArea({ bottom: 34, height: 874 });
    await layOut(screen.getByTestId('review-bar'), 120);
    await openCard();
    await layOut(bar()!, 80);
    await layOut(screen.getByTestId('fiche-footer'), 44);
    await press(screen.getByRole('button', { name: /^Ranger, / }));
    await settle();
    await takeOut('Cuisine');
    await save('Mettre dans À trier');

    // The bar, then « Reprendre » with its gap; no room for the tabs, which are not there.
    const usual = 34 + tokens.spacing.sm;
    expect(toastText()).toBe('Dans À trier.');
    expect(toastBottom()).toBe(usual + 80 + tokens.spacing.sm + 44);
    await press(screen.getByRole('button', { name: 'Fermer la reprise' }));
    expect(toastBottom()).toBe(usual + 80);

    await pressBar('Bien rangé');
    expect(cardShown()).toBe('Kafka');
    expect(toastBottom()).toBe(usual + 120);
  });

  test('The bar does not count as fiche already seen', async () => {
    await setFontScale(1);
    await showItems([filed('Helm')]);
    await openCard();
    // 800 points over the home indicator.
    const height = 800 + 34;
    await layOutFiche({ templateBottom: 3000, height, tabBarHeight: 34 });
    await fireEvent(screen.getByTestId('fiche-review-bar'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 720, width: 390, height: 80 } },
    });

    await scrollFiche(2200, { height });
    expect(ficheProgress()).toBeLessThan(100);

    await scrollFiche(2280, { height });
    expect(ficheProgress()).toBe(100);
    const { contentContainerStyle } = screen.getByTestId('fiche-scroll').props;
    const free = styleOf({ props: { style: contentContainerStyle } } as never).paddingBottom;
    expect(free).toBeGreaterThanOrEqual(80);
  });

  test('An item whose last analysis failed is settled the same way', async () => {
    const failed = filed('Raté', { status: 'failed', last_error: 'too_long' });
    await showItems([failed, filed('B')]);
    expect(within(itemCard()!).getByText('Échec')).toBeVisible();

    await openCard();

    const shown = screenText(screen.getByTestId('fiche-template'));
    for (const line of ficheLines(tutorialFiche())) {
      expect(shown).toContain(line);
    }
    expect(screen.getByText('Analyse en échec')).toBeVisible();
    await pressBar('Bien rangé');
    expect(cardShown()).toBe('B');
  });

  test('An item the copy does not hold yet has no bar', async () => {
    const late = filed('Tarte tatin');
    await showItems([late], []);
    await openCard();

    expect(allTexts().length).toBeGreaterThan(0);
    expect(screen.queryByTestId('fiche-template')).toBeNull();
    expect(bar()).toBeNull();
    await goBack();
    await settle();
    expect(cardShown()).toBe('Tarte tatin');
  });

  test('Opening a fiche from a card starts its reading', async () => {
    const helm = filed('Helm', { read_status: 'to_read' });
    const app = await showItems([helm]);
    expect(await app.queue.pending()).toEqual([]);
    expect(sentWrites(app)).toEqual([]);

    await openCard();
    await goBack();
    await settle();

    // A fiche to read is read once its position is recorded, 0 at the opening (RG-75).
    expect(sentWrites(app)).toEqual([
      ['PUT', `/api/items/${helm.id}/progress`, expect.objectContaining({ read_progress: 0 })],
    ]);
    await goBack();
    await settle();
    // Neither to read any more nor, never scrolled, to resume.
    expect(app.pathname()).toBe('/');
    expect(today().queryByRole('button', { name: /Helm/ })).toBeNull();
    expect(today().queryByText('Reprendre la lecture')).toBeNull();
  });
});

describe('The review read before the network was lost can still be gone through', () => {
  test('Cards are passed and fiches read without network', async () => {
    const items = ['A', 'B', 'C'].map((title) => filed(title));
    const app = await showItems(items);
    app.writes.networkOff = true;
    app.server.fallback = () => answers.noAnswer();

    await pressCard('Bien rangé');
    await openCard();
    expect(screen.getByTestId('fiche-template')).toBeVisible();
    await pressBar('Bien rangé');
    expect(cardShown()).toBe('C');
    expect(alertsShown()).toEqual([]);
    expect(screen.queryByText('Pas de réseau')).toBeNull();

    await press(headerDone()!);
    await settle();

    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');
    expect(app.pathname()).toBe('/review');
    expect(cardShown()).toBe('C');
    await passAll();
  });
});
