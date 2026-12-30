// The review card by card (RG-148, review-deck design D1 to D5, D11), on the app's real routes and a
// real copy. jest starts at an accessibility text size: the tests of what is cut or drawn at the
// standard sizes only set one.
import { impactAsync, notificationAsync } from 'expo-haptics';
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Dimensions, type ViewProps, type ViewStyle } from 'react-native';

import { move } from '@/features/classification/sheet/__fixtures__/filingSheet';
import { hidden, pictureIn } from '@/features/covers/__fixtures__/picture';
import {
  genericExample,
  plain,
  recipeExample,
  tipExample,
  tutorialFiche,
} from '@/features/fiche/__fixtures__/fiche';
import {
  aCategory,
  aContentType,
  anAsset,
  anItem,
  aPassage,
  aTag,
  lastPage,
  type Fiche,
  type Item,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_SERVER_URL, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { openReview } from '@/testing/openReview';
import {
  actionsOf,
  chooseAction,
  goBack,
  press,
  screenText,
  scrollCommands,
  setHeaderHeight,
  setSafeArea,
  settle,
  styleOf,
  textOf,
  type App,
} from '@/testing/renderApp';
import { aReview, type Review } from '@/testing/review';
import { resetSettings } from '@/testing/settings';
import { PATTERN, patternOf } from '@/ui/art/patternOf';
import tokens from '@/ui/theme/tokens.json';

import {
  inDeck,
  at,
  bottomDone,
  cardShown,
  copyWithBlock,
  drawnBefore,
  headerDone,
  inReview,
  itemCard,
  passAll,
  place,
  pressCard,
  proposal,
  proposalOrder,
  requested,
  rowTitles,
  sentWrites,
  showAll,
  showCards,
  showReview,
  today,
} from './__fixtures__/review';
import { RISES_MS } from './end/useNightfall';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: 'light' },
  notificationAsync: jest.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));

const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

beforeEach(resetSettings);

afterEach(async () => {
  await act(async () => Dimensions.set({ window }));
  jest.restoreAllMocks();
  await tearDown();
});

const INFRA = 3;
const DEV = 4;
const KUBERNETES = 7;
const CUISINE = 9;
const LAST_REVIEW_AT = '2026-12-04T07:12:00Z';

const proposed = { status: 'proposed' as const, item_count: 1 };
const kubernetes = (overrides = {}) =>
  aCategory(KUBERNETES, 'Kubernetes', { parent_id: INFRA, ...proposed, ...overrides });
const names = (): PageContent => ({
  categories: [
    aCategory(INFRA, 'Infra & DevOps'),
    aCategory(DEV, 'Dev'),
    aCategory(KUBERNETES, 'Kubernetes', { parent_id: INFRA }),
    aCategory(CUISINE, 'Cuisine'),
  ],
  contentTypes: [
    aContentType('tutorial', 'Tuto'),
    aContentType('tech_article', 'Article technique'),
    aContentType('recipe', 'Recette'),
  ],
  tags: [aTag(1, 'kubernetes'), aTag(2, 'helm')],
});

/** An item filed in Cuisine, with nothing to look at. */
const filed = (title: string, overrides: Partial<Item> = {}) =>
  anItem({
    title,
    status: 'analyzed',
    category_id: CUISINE,
    content_type: 'recipe',
    analyzed_at: at('02:00'),
    ...overrides,
  });
const helm = (overrides: Partial<Item> = {}) =>
  filed('Helm', {
    category_id: KUBERNETES,
    content_type: 'tutorial',
    site_name: 'helm.sh',
    tag_ids: [1, 2],
    fiche: tutorialFiche(),
    ...overrides,
  });
const tatin = () => filed('Tarte tatin');

/** The app on the review of `items`, which the copy holds too. */
function showItems(items: Item[], review: Partial<Omit<Review, 'items'>> = {}): Promise<App> {
  return showReview(aReview({ items, ...review }), {
    content: copyWithBlock({
      ...names(),
      categories: [...(names().categories ?? []), ...(review.proposed_categories ?? [])],
      items,
    }),
  });
}

/** From now on, the server accepts every write and each sync brings `item` as corrected. */
function accepts(app: App, item: Item): void {
  app.writes.fallback = () => writeAnswers.ok(item);
  app.server.fallback = () =>
    answers.page(lastPage({ items: [item], lastReviewAt: LAST_REVIEW_AT }, 'T5'));
}

const card = () => {
  const shown = itemCard();
  if (shown === null) {
    throw new Error('No card of an item is shown');
  }
  return within(shown);
};
const button = (name: string) => today().getByRole('button', { name });
const texts = (count: number) => Array.from({ length: count }, (_, index) => `Texte ${index}`);
/** Every card drawn: the one shown, the next one, the one leaving. */
const drawnCards = () => inDeck().queryAllByTestId(/^card:/, { includeHiddenElements: true });
/** The labels of the views VoiceOver was sent to since the last call. */
function focused(): string[] {
  const { mock } = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  const labels = mock.calls
    .filter(([, event]) => event === 'focus')
    // React Native's jest setup draws a view by a component: its instance holds its props.
    .map(([view]) => String((view as unknown as { props: ViewProps }).props.accessibilityLabel));
  mock.calls.length = 0;
  return labels;
}
const readLine = () => textOf(card().getByText(/^Lire la fiche entière/)).replaceAll('\u00a0', ' ');

describe('The review opens card by card, what asks for a look first', () => {
  test('The card of a proposal fills the deck: nothing of the next one shows under it', async () => {
    await showItems([filed('A')], { proposed_categories: [aCategory(12, 'Jardin', proposed)] });

    expect(styleOf(inReview().getByTestId('proposal:category:12'))).toMatchObject({
      flexGrow: 1,
      justifyContent: 'space-between',
    });
    // Its name is said as loud as the title of the card of an item.
    expect(styleOf(inReview().getByText('Jardin'))).toMatchObject({
      fontSize: tokens.titleSizes.subheading,
      fontWeight: '700',
    });
  });

  test('The first card is shown alone with its place', async () => {
    await showItems([filed('A'), filed('B'), filed('C')], {
      proposed_categories: [aCategory(12, 'Jardin', proposed)],
    });

    expect(cardShown()).toBe('proposal:category:12');
    expect(place()).toBe('1 sur 4');
    expect(button('Précédente')).toBeDisabled();
    expect(screen.queryByText('A')).toBeNull();
    expect(inReview().queryAllByTestId('review-item')).toHaveLength(0);
    expect(
      inReview().getByText('3 éléments rangés depuis ta revue de vendredi, 08:12'),
    ).toBeVisible();
  });

  test('What asks for a look comes before the rest', async () => {
    await showItems(
      [
        filed('Helm', { category_id: DEV }),
        filed('Note', { category_id: null }),
        filed('Tarte tatin'),
        filed('Proposé', { category_id: 12 }),
        filed('Partiel', { content_ok: false }),
        filed('En échec', { status: 'failed' }),
      ],
      { proposed_categories: [aCategory(12, 'Jardin', proposed)] },
    );

    expect((await passAll()).cards.slice(1)).toEqual([
      'Note',
      'Proposé',
      'Partiel',
      'En échec',
      'Helm',
      'Tarte tatin',
    ]);
  });

  test('No item of the review is left out of the cards', async () => {
    const titles = Array.from({ length: 60 }, (_, index) => `Élément ${index + 1}`);
    await showItems(
      titles.map((title) => filed(title)),
      {
        proposed_categories: [aCategory(12, 'Jardin', proposed)],
        proposed_content_types: [aContentType('video_guide', 'Guide vidéo', proposed)],
      },
    );

    const { cards, places } = await passAll();

    expect(cards).toEqual(['proposal:category:12', 'proposal:type:video_guide', ...titles]);
    expect(places.at(-1)).toBe('62 sur 62');
  });

  test('A correction does not move the cards', async () => {
    const note = filed('Note', { category_id: null, content_type: null });
    const app = await showItems([filed('A'), note, filed('B')]);
    accepts(app, { ...note, category_id: CUISINE });
    expect([cardShown(), place()]).toEqual(['Note', '1 sur 3']);
    expect(card().getByText('À trier')).toBeVisible();

    await pressCard('Corriger');
    await settle();
    await move('Cuisine');
    await press(screen.getByRole('button', { name: 'Ranger' }));

    expect([cardShown(), place()]).toEqual(['Note', '1 sur 3']);
    expect(card().getByText('Cuisine')).toBeVisible();
    expect(card().queryByText('À trier')).toBeNull();
    // It then passes by itself (`filed.test.tsx`), and is still the first one.
    await settle();
    expect([cardShown(), place()]).toEqual(['A', '2 sur 3']);
    await pressCard('Précédente');
    expect([cardShown(), place()]).toEqual(['Note', '1 sur 3']);
  });

  test('A review of a single item has one card then the last page', async () => {
    await showItems([tatin()]);
    expect(place()).toBe('1 sur 1');

    await pressCard('Bien rangé');

    expect(itemCard()).toBeNull();
    expect(inReview().getByText('Tout est vu')).toBeVisible();
  });
});

describe('The card of an item shows its filing, the essential of its fiche and its number of sections', () => {
  test('A card shows the filing and the essential of the fiche', async () => {
    await showItems([helm()]);

    expect(card().getByText('Infra & DevOps › Kubernetes')).toBeVisible();
    expect(card().getByText('Helm')).toBeVisible();
    expect(card().getByText('helm.sh · Tuto')).toBeVisible();
    expect(card().getByText('kubernetes')).toBeVisible();
    expect(card().getByText('helm')).toBeVisible();
    expect(card().getByText(plain(tutorialFiche().goal))).toBeVisible();
  });

  test('A fiche with one section says it in the singular', async () => {
    const fiche: Fiche = {
      ...tipExample(),
      steps: ['Un seul geste'],
      materials: [],
      warnings: [],
      extra_sections: [],
    };
    await showItems([filed('Astuce', { fiche })]);

    expect(readLine()).toBe('Lire la fiche entière · 1 section');
  });

  test('The card shows the version of the user', async () => {
    const fiche: Fiche = { ...genericExample(), summary: 'Un résumé.', key_points: ['Un point.'] };
    const item = filed('Courte', { fiche, analyzed_at: '2026-11-20T03:00:00Z' });
    const passages = [
      aPassage(item, { path: 'summary', text: 'Un résumé.' }, 'Mon résumé.'),
      aPassage(item, { path: 'key_points/0', text: 'Un point.' }, null, { change: 'removed' }),
    ];
    const count = fiche.sections.length;
    await showItems([{ ...item, passages }]);

    expect(card().getByText('Mon résumé.')).toBeVisible();
    expect(readLine()).toBe(`Lire la fiche entière · ${count} section${count > 1 ? 's' : ''}`);
  });

  test('a fiche without any section besides its essential gives no number', async () => {
    const fiche: Fiche = { ...genericExample(), sections: [], key_points: [] };
    await showItems([filed('Courte', { fiche })]);

    expect(readLine()).toBe('Lire la fiche entière');
  });

  test('The essential of a recipe is its size', async () => {
    const fiche: Fiche = {
      ...recipeExample(),
      servings: '4 personnes',
      ingredients: texts(12).map((name) => ({ name, quantity: null })),
      steps: texts(8),
    };
    await showItems([filed('Tarte tatin', { fiche })]);

    const size = textOf(card().getByText(/ingrédients/)).replaceAll('\u00a0', ' ');
    expect(size).toBe('4 personnes · 12 ingrédients · 8 étapes');
  });

  test('A fiche of an unknown format has a card without number', async () => {
    const fiche = { template: 'podcast', topic: 'Un épisode' } as unknown as Fiche;
    await showItems([filed('Podcast', { fiche })]);

    expect(readLine()).toBe('Lire la fiche entière');
    expect(card().getByText('Podcast')).toBeVisible();
    expect(card().getByText('Cuisine')).toBeVisible();
    expect(card().queryByText('Un épisode')).toBeNull();
  });

  test('A partial content is said on the card', async () => {
    await showItems([filed('Partiel', { content_ok: false })]);

    expect(card().getByText('Contenu partiel')).toBeVisible();
    expect(itemCard()?.props.accessibilityLabel).toContain('contenu partiel');
  });

  test('A long essential is cut on the card and read whole by VoiceOver', async () => {
    await setFontScale(1);
    const long = 'Un mot. '.repeat(113).trim();
    await showItems([filed('Longue', { fiche: { ...genericExample(), summary: long } })]);
    const essential = () => card().getByText(long);

    expect(long.length).toBeGreaterThan(900);
    expect(essential().props.numberOfLines).toBe(6);
    expect(itemCard()?.props.accessibilityLabel).toContain(long);

    await setFontScale(1.786);
    expect(essential().props.numberOfLines).toBeUndefined();
  });

  test('the label says everything the card shows', async () => {
    await showItems([helm({ fiche: { ...genericExample(), summary: 'Un résumé.' } })]);

    expect(String(itemCard()?.props.accessibilityLabel).replaceAll('\u00a0', ' ')).toBe(
      'Helm, Infra & DevOps › Kubernetes, helm.sh, Tuto, helm, kubernetes. Un résumé. Lire la fiche entière, 2 sections',
    );
  });

  test('A proposed category and a proposed type carry their badges on the card', async () => {
    await showReview(aReview({ items: [helm({ content_type: 'video_guide' })] }), {
      content: copyWithBlock({
        categories: [aCategory(INFRA, 'Infra & DevOps'), kubernetes()],
        contentTypes: [aContentType('video_guide', 'Guide vidéo', proposed)],
        items: [helm({ content_type: 'video_guide' })],
      }),
    });

    expect(card().getByText('Proposée')).toBeVisible();
    expect(card().getByText('Proposé')).toBeVisible();
  });
});

describe('The app shows the cover, or the pattern of the item, in one place', () => {
  test('A card of the review shows the cover on top', async () => {
    await setFontScale(1);
    const cover = { id: '01J00000000000000000000C01', width: 450, height: 800 };
    const without = filed('Sans', { kind: 'note', url: null });
    await showItems([filed('Avec', { url: 'https://a.test/', cover }), without]);
    const colour = aCategory(CUISINE, 'Cuisine').display_color;

    expect(card().getByTestId('cover-image', hidden).props.source).toMatchObject({
      uri: `${TEST_SERVER_URL}/api/assets/${cover.id}`,
      headers: { Authorization: `Bearer ${TEST_TOKEN}` },
    });
    expect(card().queryByTestId('cover')).toBeNull();
    expect(styleOf(card().getByTestId('cover', hidden))).toMatchObject({ aspectRatio: 2 });
    const noneAtTheLargest = async () => {
      await setFontScale(1.786);
      expect(card().queryByTestId('cover', hidden)).toBeNull();
      expect(card().queryByTestId('ink-pattern', hidden)).toBeNull();
      await setFontScale(1);
    };
    await noneAtTheLargest();

    await pressCard('Bien rangé');
    expect(cardShown()).toBe('Sans');
    // As wide, half as tall.
    expect(styleOf(card().getByTestId('cover', hidden))).toMatchObject({ aspectRatio: 4 });
    const { layers, drawing } = pictureIn(itemCard()!);
    expect(layers).toEqual(['ink-pattern', 'icon']);
    expect(drawing).toMatchObject({ fill: colour, symbols: ['note.text'] });
    const { centre } = patternOf(without.id);
    expect(drawing.pattern.centre).toEqual([
      expect.closeTo(centre.x / PATTERN.width),
      expect.closeTo(centre.y / PATTERN.height),
    ]);
    expect(card().queryByTestId('ink-pattern')).toBeNull();
    await noneAtTheLargest();
  });

  test('a card of the review shows the cover of a captured image, never the image itself', async () => {
    await setFontScale(1);
    const cover = { id: '01J00000000000000000000C01', width: 600, height: 800 };
    const assets = [anAsset('A1', { width: 3_000, height: 4_000 })];
    await showItems([filed('Plan', { kind: 'image', url: null, assets, cover })]);

    expect(card().getByTestId('cover-image', hidden).props.source).toMatchObject({
      uri: `${TEST_SERVER_URL}/api/assets/${cover.id}`,
    });
    expect(card().queryByTestId('item-image', hidden)).toBeNull();
  });
});

describe('Bien rangé or a filing goes to the next card and records nothing', () => {
  test('Bien rangé shows the next card and sends nothing', async () => {
    const app = await showItems([helm(), tatin()]);
    const syncs = app.server.requests.length;

    await pressCard('Bien rangé');
    await settle();

    expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
    expect(requested(app)).toEqual([['GET', '/api/review']]);
    expect(app.server.requests).toHaveLength(syncs);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('Plus tard leaves the proposal untreated', async () => {
    const app = await showItems([helm()], { proposed_categories: [kubernetes()] });
    expect(today().queryByRole('button', { name: 'Bien rangé' })).toBeNull();
    expect(today().queryByRole('button', { name: 'Corriger' })).toBeNull();

    await pressCard('Plus tard');

    expect(cardShown()).toBe('Helm');
    expect(sentWrites(app)).toEqual([]);
  });

  test('A treated proposal stays until Suivante', async () => {
    const app = await showItems([helm()], { proposed_categories: [kubernetes()] });
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));

    await press(button('Accepter Kubernetes'));
    await settle();
    expect(proposal('category', KUBERNETES).getByText('✓ Acceptée')).toBeVisible();
    expect(today().queryByRole('button', { name: 'Plus tard' })).toBeNull();
    await pressCard('Suivante');

    expect(cardShown()).toBe('Helm');
  });

  test('A quick second press passes a second card', async () => {
    await showItems([filed('A'), filed('B'), filed('C'), filed('D')]);

    await fireEvent.press(button('Bien rangé'));
    // Still leaving, over the second one.
    expect(drawnCards()).toHaveLength(3);
    expect(cardShown()).toBe('B');
    await fireEvent.press(button('Bien rangé'));

    expect([cardShown(), place()]).toEqual(['C', '3 sur 4']);
    await settle();
    expect([cardShown(), place()]).toEqual(['C', '3 sur 4']);
  });

  test('two presses before anything is drawn again pass two cards', async () => {
    await showItems([filed('A'), filed('B'), filed('C'), filed('D')]);
    const pass = button('Bien rangé');

    await act(async () => {
      pass.props.onClick?.({ nativeEvent: {} });
      pass.props.onClick?.({ nativeEvent: {} });
    });

    expect([cardShown(), place()]).toEqual(['C', '3 sur 4']);
  });
});

describe('What the screen does around the card', () => {
  test('another card starts at its top, whichever way it comes', async () => {
    await showItems([filed('A'), filed('B')]);
    await setHeaderHeight(98);
    scrollCommands();

    await pressCard('Bien rangé');
    expect(scrollCommands()).toEqual([{ y: -98, animated: false }]);
    await pressCard('Précédente');
    expect(scrollCommands()).toEqual([{ y: -98, animated: false }]);
  });

  test('a write that waits is said on the card, and the review cannot be completed', async () => {
    const app = await showItems([], { proposed_categories: [kubernetes()] });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await press(button('Accepter Kubernetes'));
    expect(inReview().getByText('Envoi au serveur…')).toBeVisible();

    await pressCard('Plus tard');
    expect(inReview().getByText('Tout est vu')).toBeVisible();
    expect(inReview().getByText('Envoi au serveur…')).toBeVisible();
    expect(bottomDone()).toBeDisabled();

    await act(async () => held.release(writeAnswers.ok(kubernetes({ status: 'active' }))));
    await settle();
    expect(inReview().queryByText('Envoi au serveur…')).toBeNull();
    expect(bottomDone()).toBeEnabled();
  });
});

describe('The card before comes back', () => {
  test('Précédente undoes a card passed by mistake', async () => {
    const app = await showItems([helm(), tatin()]);
    await pressCard('Bien rangé');

    await pressCard('Précédente');

    expect([cardShown(), place()]).toEqual(['Helm', '1 sur 2']);
    expect(button('Précédente')).toBeDisabled();
    expect(sentWrites(app)).toEqual([]);
  });

  test('A treated proposal comes back treated', async () => {
    const app = await showItems([helm()], { proposed_categories: [kubernetes()] });
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));
    await press(button('Accepter Kubernetes'));
    await settle();
    await pressCard('Suivante');

    await pressCard('Précédente');

    expect(proposal('category', KUBERNETES).getByText('✓ Acceptée')).toBeVisible();
    expect(proposal('category', KUBERNETES).queryAllByRole('button')).toHaveLength(0);
  });
});

/** The last page in the page, then on the night (`end/night.test.tsx`). */
const LAST_PAGES = [
  ['at an accessibility text size', 2],
  ['on the night', 1],
] as const;

describe.each(LAST_PAGES)(
  'The last page says what is left and completes the review, %s',
  (_, size) => {
    beforeEach(() => setFontScale(size));
    const HELP = 'Tout est juste par défaut : corrige seulement ce qui est faux.';

    test('Reaching the last page completes nothing', async () => {
      const app = await showItems([helm(), tatin()]);
      await pressCard('Bien rangé');
      expect(inReview().queryByText('Tout est vu')).toBeNull();
      expect(bottomDone()).toBeNull();

      await pressCard('Bien rangé');
      await settle();

      expect(inReview().getByText('Tout est vu')).toBeVisible();
      expect(inReview().getByText(HELP)).toBeVisible();
      expect(inReview().queryByText(/non traitée/)).toBeNull();
      expect(bottomDone()).toBeVisible();
      expect(headerDone()).not.toBeNull();
      expect(button('Précédente')).toBeEnabled();
      expect(button('Liste')).toBeVisible();
      expect(place()).toBeNull();
      expect(sentWrites(app)).toEqual([]);
    });

    test('The proposals left are counted', async () => {
      const jardin = aCategory(12, 'Jardin', proposed);
      const app = await showItems([helm()], {
        proposed_categories: [kubernetes(), jardin],
        proposed_content_types: [aContentType('video_guide', 'Guide vidéo', proposed)],
      });
      app.writes.answer(
        writeAnswers.ok(kubernetes({ status: 'active' })),
        writeAnswers.ok({ ...jardin, status: 'active' }),
      );
      await press(button('Accepter Kubernetes'));
      await settle();
      await pressCard('Suivante');
      await passAll();
      expect(
        inReview().getByText('2 propositions non traitées reviendront à la prochaine revue.'),
      ).toBeVisible();

      await showAll();
      await press(button('Accepter Jardin'));
      await settle();
      await showCards();

      expect(
        inReview().getByText('1 proposition non traitée reviendra à la prochaine revue.'),
      ).toBeVisible();
    });

    test('The last card comes back from the last page', async () => {
      await showItems([helm(), tatin()]);
      await passAll();

      await pressCard('Précédente');

      expect([cardShown(), place()]).toEqual(['Tarte tatin', '2 sur 2']);
    });
  },
);

describe('The whole review can be seen as a list', () => {
  test('Tout voir shows everything and En cartes comes back to the card', async () => {
    const titles = Array.from({ length: 60 }, (_, index) => `Élément ${index + 1}`);
    await showItems(
      titles.map((title) => filed(title, title === 'Élément 9' ? { category_id: null } : {})),
      {
        proposed_categories: [aCategory(12, 'Jardin', proposed)],
        proposed_content_types: [aContentType('video_guide', 'Guide vidéo', proposed)],
      },
    );
    for (const label of ['Plus tard', 'Plus tard', 'Bien rangé', 'Bien rangé']) {
      await pressCard(label);
    }
    expect(place()).toBe('5 sur 62');

    await showAll();
    expect(proposalOrder()).toEqual(['proposal:category:12', 'proposal:type:video_guide']);
    // In the list, a proposal is as high as its text.
    expect(styleOf(inReview().getByTestId('proposal:category:12'))).not.toHaveProperty('flexGrow');
    // A list draws its first rows, then the others as it scrolls: all of them are its data.
    const { data } = screen.getByTestId('review-screen').props as {
      data: { item: { summary: Item } }[];
    };
    expect(data.map(({ item }) => item.summary.title)).toEqual(titles);
    expect(rowTitles()).toEqual(titles.slice(0, rowTitles().length));

    await showCards();
    expect(place()).toBe('5 sur 62');
  });

  test('What is done in the list shows on the cards', async () => {
    const app = await showItems([helm()], { proposed_categories: [kubernetes()] });
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));
    await showAll();
    await press(button('Accepter Kubernetes'));
    await settle();

    await showCards();

    expect(cardShown()).toBe(`proposal:category:${KUBERNETES}`);
    expect(proposal('category', KUBERNETES).getByText('✓ Acceptée')).toBeVisible();
  });
});

describe('The review opens on its cards', () => {
  test('The review opens on the cards again', async () => {
    const item = helm();
    const app = await showItems([item]);
    await showAll();
    expect(itemCard()).toBeNull();
    await goBack();
    await settle();
    expect(app.pathname()).toBe('/');
    app.writes.answer(writeAnswers.ok(aReview({ items: [item] })));

    await openReview();

    expect(cardShown()).toBe('Helm');
  });
});

describe('Few cards are drawn whatever the number of items', () => {
  test('A thousand items draw three cards at most', async () => {
    await setFontScale(1);
    await showItems(Array.from({ length: 1_000 }, (_, index) => filed(`Élément ${index}`)));
    const counts = [drawnCards().length];

    for (let pass = 0; pass < 3; pass += 1) {
      await fireEvent.press(button('Bien rangé'));
      counts.push(drawnCards().length);
    }

    expect([cardShown(), place()]).toEqual(['Élément 3', '4 sur 1000']);
    expect(counts).toEqual([2, 3, 3, 3]);

    for (let later = 0; later < 3; later += 1) {
      await fireEvent.press(button('Plus tard'));
      counts.push(drawnCards().length);
    }
    expect([cardShown(), place()]).toEqual(['Élément 6', '4 sur 1000']);
    // Passed while the pile is aside, it leaves over the one that goes under.
    await fireEvent.press(button('Bien rangé'));
    counts.push(drawnCards().length);
    expect(counts.slice(4)).toEqual([3, 3, 3, 3]);
    expect(rowTitles()).toEqual([]);
  });
});

describe('The cards are usable with large texts, VoiceOver and reduced motion', () => {
  test('Nothing is cut at the largest text size', async () => {
    const [title, essential] = [texts(30).join(' '), texts(60).join(' ')];
    await setFontScale(3.571);
    await showItems([
      helm({
        title,
        fiche: { ...tutorialFiche(), goal: essential },
        cover: { id: '01J00000000000000000000C01', width: 450, height: 800 },
      }),
      tatin(),
    ]);

    for (const text of [title, essential]) {
      expect(card().getByText(text).props.numberOfLines ?? 0).toBe(0);
    }
    expect(card().queryByTestId('cover', { includeHiddenElements: true })).toBeNull();
    const scrolled = inReview();
    for (const name of ['Plus tard', 'Corriger', 'Bien rangé']) {
      expect(scrolled.getByRole('button', { name })).toBeVisible();
    }
    expect(drawnBefore(essential, 'Plus tard')).toBe(true);
    const lines = screenText(screen.getByTestId('review-screen')).split('\n');
    expect(lines.slice(-3)).toEqual(['Plus tard', 'Corriger', 'Bien rangé']);
  });

  test('VoiceOver has every gesture as an action', async () => {
    const app = await showItems([filed('A'), filed('B'), filed('C')]);
    expect(actionsOf(itemCard()!)).toEqual(['Bien rangé', 'Plus tard', 'Corriger…']);
    await pressCard('Bien rangé');
    expect(actionsOf(itemCard()!)).toEqual(['Bien rangé', 'Plus tard', 'Corriger…', 'Précédente']);

    await chooseAction(itemCard()!, 'Corriger…');
    await settle();
    expect(app.pathname()).toMatch(/^\/filing\//);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();
    expect(cardShown()).toBe('B');

    await chooseAction(itemCard()!, 'Bien rangé');
    expect([cardShown(), place()]).toEqual(['C', '3 sur 3']);
    await chooseAction(itemCard()!, 'Précédente');
    expect([cardShown(), place()]).toEqual(['B', '2 sur 3']);
    await chooseAction(itemCard()!, 'Plus tard');
    expect([cardShown(), place()]).toEqual(['C', '2 sur 3']);
    await chooseAction(itemCard()!, 'Précédente');
    expect([cardShown(), place()]).toEqual(['B', '2 sur 3']);
    expect(sentWrites(app)).toEqual([]);
  });

  test('a proposal has its own as actions, the one that goes on by its name of the moment', async () => {
    const app = await showItems([], { proposed_categories: [kubernetes(), kubernetes({ id: 8 })] });
    // What it says is read as one, before its buttons.
    const block = () => proposal('category', KUBERNETES).getAllByLabelText(/Kubernetes/)[0]!;
    expect(actionsOf(block())).toEqual(['Plus tard']);
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));
    await press(button('Accepter Kubernetes'));
    await settle();
    expect(actionsOf(block())).toEqual(['Suivante']);

    await chooseAction(block(), 'Suivante');

    expect(place()).toBe('2 sur 2');
  });

  test('VoiceOver says the place of the card', async () => {
    await showItems([filed('A')], { proposed_categories: [kubernetes()] });
    const [block] = proposal('category', KUBERNETES).getAllByLabelText(/Kubernetes/);
    expect(block).toHaveAccessibilityValue({ text: '1 sur 2' });

    await pressCard('Plus tard');

    expect(itemCard()).toHaveAccessibilityValue({ text: '2 sur 2' });
  });

  test.each(LAST_PAGES)('VoiceOver follows the card shown, %s', async (_, size) => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    await setFontScale(size);
    focused();
    await showItems([filed('A'), filed('B')]);
    await settle();
    // Not at the opening: iOS chooses then.
    expect(focused()).toEqual([]);

    await pressCard('Bien rangé');
    await settle();
    expect(focused()).toEqual([expect.stringMatching(/^B, /)]);
    // The card behind and the one leaving are not there for VoiceOver.
    expect(inReview().getAllByTestId('review-card')).toHaveLength(1);

    await pressCard('Bien rangé');
    await settle();
    expect(focused()).toEqual(['Tout est vu']);

    await pressCard('Précédente');
    await settle();
    expect(focused()).toEqual([expect.stringMatching(/^B, /)]);
  });
});

describe.each(LAST_PAGES)('Tout est vu enters once, with a single vibration, %s', (_, size) => {
  /** When the first of it enters: the night rises first. */
  const starts = size === 1 ? RISES_MS + 160 : 0;
  const success = () => jest.mocked(notificationAsync).mock.calls.length;
  const ticks = () => jest.mocked(impactAsync).mock.calls.length;
  /**
   * How each element of the last page comes in, in their order: from how many points below, in how
   * long, after which wait; null for one that is simply there.
   */
  const entering = () =>
    screen.queryAllByTestId(/^end:/).map((node) => {
      const { animationName, animationDuration, animationDelay } = styleOf(node);
      const from = (animationName as { from?: ViewStyle } | undefined)?.from;
      const [rise] = (from?.transform ?? []) as { translateY: number }[];
      return rise === undefined ? null : [rise.translateY, animationDuration, animationDelay];
    });

  beforeEach(async () => {
    await setFontScale(size);
    jest.mocked(notificationAsync).mockClear();
    jest.mocked(impactAsync).mockClear();
  });

  test('The last page enters once a review, with one vibration', async () => {
    await showItems([filed('A'), filed('B')]);
    await pressCard('Bien rangé');
    expect([success(), ticks()]).toEqual([0, 0]);
    await pressCard('Bien rangé');
    expect(inReview().getByText('Tout est vu')).toBeVisible();
    expect([success(), ticks()]).toEqual([1, 0]);
    // The whole page, in turn, by the movement of the app.
    const turns = entering();
    expect(turns.length).toBeGreaterThan(2);
    expect(turns).toEqual(turns.map((_turn, order) => [8, 240, starts + order * 40]));

    // The same review again: back and forth, then by the list.
    await pressCard('Précédente');
    await pressCard('Bien rangé');
    await showAll();
    await showCards();
    expect(inReview().getByText('Tout est vu')).toBeVisible();
    expect(entering()).toEqual(turns.map(() => null));
    expect(success()).toBe(1);
  });

  test('A review opened again on its last page does not vibrate', async () => {
    const items = [filed('A')];
    const app = await showItems(items);
    await pressCard('Bien rangé');
    expect(success()).toBe(1);
    await goBack();
    app.writes.answer(writeAnswers.ok(aReview({ items })));
    await openReview();
    expect(inReview().getByText('Tout est vu')).toBeVisible();

    await pressCard('Précédente');
    await pressCard('Bien rangé');

    expect(success()).toBe(1);
  });
});

describe('What a card says of its other categories', () => {
  test('two lines at most at the standard sizes, whole at the largest', async () => {
    await setFontScale(1);
    await showItems([filed('A', { secondary_category_ids: [DEV, INFRA] }), filed('B')]);
    const others = () => card().getByText(/^Aussi dans/).props.numberOfLines as number | undefined;
    expect(others()).toBe(2);

    await setFontScale(1.786);
    expect(others()).toBeUndefined();
  });
});

describe('The buttons under the card', () => {
  test('are fixed over the scroll at the standard sizes, and follow the card at the largest', async () => {
    await setFontScale(1);
    await showItems([helm(), tatin()]);
    await setSafeArea({ bottom: 34, height: 874 });
    expect(inReview().queryByRole('button', { name: 'Bien rangé' })).toBeNull();
    expect(styleOf(screen.getByTestId('review-bar'))).toMatchObject({ position: 'absolute' });
    const freeUnder = () => {
      const { contentContainerStyle } = screen.getByTestId('review-screen').props;
      return Number(styleOf({ props: { style: contentContainerStyle } } as never).paddingBottom);
    };
    // Until they are laid out, the buttons count for the 52 points they are known to have.
    const alone = freeUnder() - 52;
    await fireEvent(screen.getByTestId('review-bar'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 720, width: 390, height: 80 } },
    });
    // The end of a long card scrolls clear of the buttons.
    expect(freeUnder()).toBe(alone + 80);

    await setFontScale(1.786);
    expect(inReview().getByRole('button', { name: 'Bien rangé' })).toBeVisible();
    expect(screen.queryByTestId('review-bar')).toBeNull();
    expect(freeUnder()).toBe(alone);
  });
});
