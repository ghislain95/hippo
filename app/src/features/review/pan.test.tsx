// A card of the review taken by a finger (RG-148, review-deck design D8), on the app's real routes.
// How it moves is proven on the brick (`ui/motion/CardDeck.test.tsx`).
import { screen } from 'expo-router/testing-library';
import { impactAsync } from 'expo-haptics';

import { aCategory, anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { interruptCard, letGo, moveCard, takeCard } from '@/testing/pan';
import { takeByScroll, touchDown, wait } from '@/testing/press';
import { allTexts, press, settle, styleOf, textOf, type App } from '@/testing/renderApp';
import { aReview, type Review } from '@/testing/review';
import tokens from '@/ui/theme/tokens.json';

import {
  at,
  cardShown,
  copyWithBlock,
  inReview,
  itemCard,
  place,
  requested,
  sentWrites,
  showReview,
} from './__fixtures__/review';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));

beforeEach(() => jest.mocked(impactAsync).mockClear());

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const CUISINE = 9;
const KUBERNETES = 7;
const filed = (title: string): Item =>
  anItem({ title, status: 'analyzed', category_id: CUISINE, analyzed_at: at('02:00') });
const kubernetes = () => aCategory(KUBERNETES, 'Kubernetes', { status: 'proposed', item_count: 1 });

function show(titles: string[], review: Partial<Omit<Review, 'items'>> = {}): Promise<App> {
  const items = titles.map(filed);
  return showReview(aReview({ items, ...review }), {
    content: copyWithBlock({
      items,
      categories: [aCategory(CUISINE, 'Cuisine'), ...(review.proposed_categories ?? [])],
    }),
  });
}

/** The words a card shows while it is taken, with how much each is seen. */
const words = () =>
  screen
    .queryAllByTestId(/^card-word:/, { includeHiddenElements: true })
    .map((node) => [textOf(allTexts(node)[0]!), styleOf(node).opacity]);

describe('A card follows the finger and a gesture never writes', () => {
  test('A card taken to the right is passed', async () => {
    const app = await show(['Helm', 'Tarte tatin']);

    await takeCard(0.34);
    expect(words()).toContainEqual(['Bien rangé', expect.anything()]);
    await letGo();
    await settle();

    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
    expect(requested(app)).toEqual([['GET', '/api/review']]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('A card taken to the left opens Corriger and comes back', async () => {
    const app = await show(['Helm', 'Tarte tatin']);

    await takeCard(-0.34);
    await letGo();
    await settle();
    expect(app.pathname()).toMatch(/^\/correct\//);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();

    expect(app.pathname()).toBe('/review');
    expect([cardShown(), place()]).toEqual(['Helm', '1 sur 2']);
    expect(sentWrites(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('A card let go too early comes back', async () => {
    const app = await show(['Helm', 'Tarte tatin']);

    for (const share of [0.25, -0.25]) {
      await takeCard(share);
      await letGo();
      await settle();
    }

    expect(cardShown()).toBe('Helm');
    expect(app.pathname()).toBe('/review');
  });

  test('A card thrown goes without the distance', async () => {
    await show(['Helm', 'Tarte tatin']);

    await takeCard(0.08);
    await letGo(900);
    await settle();

    expect(cardShown()).toBe('Tarte tatin');
  });

  test('A card brought back before the finger lets go does nothing', async () => {
    await show(['Helm', 'Tarte tatin']);

    await takeCard(0.4);
    await moveCard(0.02);
    await letGo();
    await settle();

    expect(cardShown()).toBe('Helm');
  });

  test('A proposal does not go to the left', async () => {
    const app = await show(['Helm'], { proposed_categories: [kubernetes()] });
    expect(words().map(([word]) => word)).toEqual(['Plus tard']);

    await takeCard(-0.4);
    await letGo(-900);
    await settle();
    expect(cardShown()).toBe(`proposal:category:${KUBERNETES}`);
    expect(app.pathname()).toBe('/review');

    await takeCard(0.4);
    await letGo();
    await settle();
    expect(cardShown()).toBe('Helm');
    expect(sentWrites(app)).toEqual([]);
  });

  test('The left edge stays to the back gesture of iOS', async () => {
    await show(['Helm']);
    const [review] = (screen.root?.queryAll(
      (node) => node.type === 'RNSScreen' && String(node.props.screenId).startsWith('review'),
    ) ?? []) as { props: Record<string, unknown> }[];

    expect(review?.props.fullScreenSwipeEnabled).toBe('false');
    expect(review?.props.gestureEnabled).not.toBe(false);
  });

  test('a touch taken away by iOS does nothing', async () => {
    await show(['Helm', 'Tarte tatin']);

    await takeCard(0.6);
    await interruptCard();
    await settle();

    expect(cardShown()).toBe('Helm');
  });

  test('two cards taken in a row are two cards passed, the last one completing nothing', async () => {
    const app = await show(['A', 'B']);

    for (let card = 0; card < 2; card += 1) {
      await takeCard(0.5);
      await letGo();
    }

    expect(inReview().getByText('Tout est vu')).toBeOnTheScreen();
    expect(sentWrites(app)).toEqual([]);
  });

  test('the button, then the finger that lets go of the same card, pass one card', async () => {
    await show(['A', 'B', 'C']);
    await takeCard(0.5);
    const pass = screen.getByRole('button', { name: 'Bien rangé' });

    await letGo(0, { before: () => pass.props.onClick({ nativeEvent: {} }) });
    await settle();

    expect([cardShown(), place()]).toEqual(['B', '2 sur 3']);
  });

  test('the word of a proposal is grey while it is untreated, green once it is', async () => {
    const app = await show(['Helm'], { proposed_categories: [kubernetes()] });
    const colourOf = (word: string) =>
      styleOf(screen.getAllByText(word, { includeHiddenElements: true })[0]!).color;
    const { success, textMuted } = tokens.colors.light;
    const [word] = screen.getAllByTestId('card-word:right', { includeHiddenElements: true });
    expect(styleOf(allTexts(word)[0]!).color).toBe(textMuted);
    expect(colourOf('Plus tard')).toBe(textMuted);

    app.writes.answer(writeAnswers.ok(aCategory(KUBERNETES, 'Kubernetes')));
    await press(screen.getByRole('button', { name: 'Accepter Kubernetes' }));
    await settle();

    expect(colourOf('Suivante')).toBe(success);
  });

  test('a card held still turns grey late: not while a slow finger starts to move it', async () => {
    await show(['Helm']);
    const colour = () => styleOf(itemCard()!).backgroundColor;
    const { border, surface } = tokens.colors.light;

    await touchDown(itemCard()!);
    await wait(180);
    expect(colour()).toBe(surface);
    await wait(60);
    expect(colour()).toBe(border);
    await takeByScroll(itemCard()!);
  });

  test('a light tap answers when the third is crossed', async () => {
    await show(['Helm']);

    await takeCard(0.2);
    expect(impactAsync).not.toHaveBeenCalled();
    await moveCard(0.4);
    expect(impactAsync).toHaveBeenCalledTimes(1);
  });
});
