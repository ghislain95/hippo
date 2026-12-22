// « Corriger… » from the review (review-correct design D1 to D3): an item's card offers « Ouvrir »
// and « Corriger… » by its context menu and to VoiceOver; the Corriger sheet opens above the review
// and writes through the queue, with or without network (RG-60, RG-71, RG-73, RG-102). The native
// menu is replaced by its card in jest: its gestures are reached through the card's actions.
import { fireEvent, screen, within } from 'expo-router/testing-library';

import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  lastPage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  alertsShown,
  chooseAction,
  goBack,
  menuChildStylesOf,
  menuTitlesOf,
  press,
  settle,
  shownTab,
  type App,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

import {
  at,
  copyWithBlock,
  inReview,
  itemRow,
  requested,
  sentWrites,
  showReview,
} from './__fixtures__/review';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const INFRA = 3;
const KUBERNETES = 7;
const CUISINE = 9;
const LAST_REVIEW_AT = '2026-12-04T07:12:00Z';

const kubernetes = () =>
  aCategory(KUBERNETES, 'Kubernetes', { parent_id: INFRA, status: 'proposed' });
const categories = () => [
  aCategory(INFRA, 'Infra & DevOps'),
  kubernetes(),
  aCategory(CUISINE, 'Cuisine'),
];
const contentTypes = () => [
  aContentType('tutorial', 'Tuto'),
  aContentType('tech_article', 'Article technique'),
];
const tags = () => [aTag(1, 'kubernetes'), aTag(2, 'helm')];

const helm = anItem({
  title: 'Helm',
  category_id: KUBERNETES,
  content_type: 'tutorial',
  tag_ids: [1, 2],
  analyzed_at: at('02:01'),
});

/** The review screen showing `item`, with Kubernetes proposed; the copy holds them. */
function showItem(item: Item = helm): Promise<App> {
  return showReview(aReview({ items: [item], proposed_categories: [kubernetes()] }), {
    content: copyWithBlock({
      categories: categories(),
      contentTypes: contentTypes(),
      tags: tags(),
      items: [item],
    }),
  });
}

/** From now on, the server accepts every write and each sync brings `item` as corrected. */
function acceptsWrites(app: App, item: Item): void {
  app.writes.fallback = () => writeAnswers.ok(item);
  app.server.fallback = () =>
    answers.page(lastPage({ items: [item], lastReviewAt: LAST_REVIEW_AT }, 'T5'));
}

const sheet = () => within(screen.getByTestId('correct-sheet'));
const row = (label: string) => sheet().getByRole('button', { name: new RegExp(`^${label}, `) });
const typeChoice = (name: string) =>
  within(screen.getByTestId('type-choices')).getByRole('button', {
    name: new RegExp(`^${name}, `),
  });
/** The box of a category, or its whole row when it has no subcategory. */
const box = (name: string) => sheet().getByRole('checkbox', { name: new RegExp(`^${name}(, |$)`) });
const ok = () => press(screen.getByRole('button', { name: 'OK' }));
const reviewReads = (app: App) => requested(app).filter(([method]) => method === 'GET');

describe('An item of the review can be corrected from its context menu', () => {
  test('The menu of an item offers Ouvrir and Corriger', async () => {
    await showItem();

    expect(menuTitlesOf('review-item')).toEqual(['Ouvrir', 'Corriger…']);
    expect(actionsOf(itemRow('Helm'))).toEqual(['Ouvrir', 'Corriger…']);
  });

  test("Ouvrir opens the item in the Aujourd'hui tab", async () => {
    const app = await showItem();

    await chooseAction(itemRow('Helm'), 'Ouvrir');
    await settle();

    expect(app.pathname()).toBe(`/item/${helm.id}`);
    expect(shownTab()).toBe('today');
    await goBack();
    await settle();
    expect(app.pathname()).toBe('/review');
    expect(within(itemRow('Helm')).getByText('Helm')).toBeVisible();
  });

  test("Corriger opens the item's sheet above the review", async () => {
    const app = await showItem();

    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();

    expect(app.pathname()).toBe(`/correct/${helm.id}`);
    // Above the review, which stays mounted under the sheet (hidden from the queries meanwhile).
    expect(screen.getByTestId('review-screen', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(sheet().getByText('Kubernetes')).toBeVisible();
    expect(sheet().getByText('Tuto')).toBeVisible();
    // The tags share one line, « kubernetes, helm ».
    expect(sheet().getByText(/\bkubernetes\b/)).toBeVisible();
    expect(sheet().getByText(/\bhelm\b/)).toBeVisible();
  });

  test('Annuler comes back to the review without writing', async () => {
    const app = await showItem();
    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();
    await press(row('Catégorie'));
    await press(box('Kubernetes'));
    await press(box('Cuisine'));
    await press(screen.getByRole('button', { name: 'Corriger' }));

    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();

    expect(app.pathname()).toBe('/review');
    expect(within(itemRow('Helm')).getByText('Infra & DevOps › Kubernetes')).toBeVisible();
    expect(sentWrites(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
    expect(reviewReads(app)).toEqual([['GET', '/api/review']]);
  });

  test('A correction is sent and shown on the card', async () => {
    const app = await showItem();
    acceptsWrites(app, { ...helm, category_id: CUISINE });
    expect(within(itemRow('Helm')).getByText('Proposée')).toBeVisible();
    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();

    await press(row('Catégorie'));
    await press(box('Kubernetes'));
    await press(box('Cuisine'));
    await ok();
    await settle();

    expect(app.pathname()).toBe('/review');
    expect(within(itemRow('Helm')).getByText('Cuisine')).toBeVisible();
    expect(within(itemRow('Helm')).queryByText('Proposée')).toBeNull();
    expect(sentWrites(app)).toEqual([
      ['PATCH', `/api/items/${helm.id}`, { category_id: CUISINE, secondary_category_ids: [] }],
    ]);
    expect(reviewReads(app)).toEqual([['GET', '/api/review']]);
  });

  test('The main category is exchanged from the review', async () => {
    const app = await showItem();
    acceptsWrites(app, {
      ...helm,
      category_id: CUISINE,
      secondary_category_ids: [KUBERNETES],
    });
    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();

    await press(row('Catégorie'));
    await press(box('Cuisine'));
    await press(sheet().getByRole('button', { name: 'En principale, Cuisine' }));
    await ok();
    await settle();

    expect(within(itemRow('Helm')).getByText('Cuisine')).toBeVisible();
    expect(within(itemRow('Helm')).getByText('Aussi dans Kubernetes')).toBeVisible();
    expect(sentWrites(app)).toEqual([
      [
        'PATCH',
        `/api/items/${helm.id}`,
        { category_id: CUISINE, secondary_category_ids: [KUBERNETES] },
      ],
    ]);
  });

  test('A correction without network is shown at once and sent later', async () => {
    const app = await showItem();
    app.writes.networkOff = true;
    app.server.fallback = () => answers.noAnswer();
    expect(within(itemRow('Helm')).getByText(/Tuto/)).toBeVisible();

    await chooseAction(itemRow('Helm'), 'Corriger…');
    await settle();
    await press(row('Type'));
    await press(typeChoice('Article technique'));
    await ok();
    await settle();

    expect(app.pathname()).toBe('/review');
    expect(within(itemRow('Helm')).getByText(/Article technique/)).toBeVisible();
    expect(sentWrites(app)).toEqual([]);
    expect(screen.queryByText('Pas de réseau')).toBeNull();
    expect(alertsShown()).toEqual([]);
    expect(await app.queue.pending()).toHaveLength(1);

    const corrected = { ...helm, content_type: 'tech_article' };
    app.writes.networkOff = false;
    acceptsWrites(app, corrected);
    await app.syncs({ items: [corrected] });
    await settle();

    expect(sentWrites(app)).toEqual([
      ['PATCH', `/api/items/${helm.id}`, { content_type: 'tech_article' }],
    ]);
    expect(within(itemRow('Helm')).getByText(/Article technique/)).toBeVisible();
  });

  test('A private item of the review is corrected like the others', async () => {
    const journal = anItem({
      title: 'Journal',
      is_private: true,
      category_id: CUISINE,
      tag_ids: [2],
      analyzed_at: at('02:05'),
    });
    const app = await showItem(journal);
    acceptsWrites(app, { ...journal, tag_ids: [2, 1] });

    await chooseAction(itemRow('Journal'), 'Corriger…');
    await settle();
    await press(row('Tags'));
    await fireEvent.changeText(screen.getByLabelText('Ajouter un tag'), 'kubernetes');
    await press(screen.getByRole('button', { name: 'Ajouter' }));
    await ok();
    await settle();

    expect(requested(app)).toEqual([
      ['GET', '/api/review'],
      ['PATCH', `/api/items/${journal.id}`],
    ]);
    expect(sentWrites(app)).toEqual([
      ['PATCH', `/api/items/${journal.id}`, { tags: ['helm', 'kubernetes'] }],
    ]);
  });
});

describe('The cards of the review and their context menu', () => {
  test('every card gives the context menu a flat style', async () => {
    await showReview(
      aReview({ items: [helm, anItem({ title: 'Pain', analyzed_at: at('02:00') })] }),
      {
        content: copyWithBlock({
          categories: categories(),
          contentTypes: contentTypes(),
          tags: tags(),
          items: [helm, anItem({ title: 'Pain', analyzed_at: at('02:00') })],
        }),
      },
    );
    const styles = menuChildStylesOf('review-item');

    expect(inReview().getAllByTestId('review-item')).toHaveLength(2);
    // One drawing per card at least, every one a plain object.
    expect(styles.length).toBeGreaterThanOrEqual(2);
    for (const style of styles) {
      // The menu's link (a Radix Slot) drops an array or a function on iOS.
      expect(typeof style).toBe('object');
      expect(style).not.toBeNull();
      expect(Array.isArray(style)).toBe(false);
    }
  });
});
