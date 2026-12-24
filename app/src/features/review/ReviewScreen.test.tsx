import { act, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { Dimensions } from 'react-native';

import { aCategory, aContentType, anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { writeAnswers } from '@/testing/fakeWrites';
import { headerTitles, press, renderApp, settle, shownTab, styleOf } from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import tokens from '@/ui/theme/tokens.json';

import {
  analysed,
  at,
  bottomDone,
  cardShown,
  copyWithBlock,
  drawnBefore,
  headerDone,
  inReview,
  itemCard,
  itemRow,
  MONDAY,
  passAll,
  pressCard,
  proposal,
  proposalOrder,
  requested,
  rowTitles,
  showAll,
  showList,
  showReview,
  TITLE,
  today,
} from './__fixtures__/review';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const NO_NETWORK =
  'La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque.';
const quoted = (text: string) => `« ${text} »`;

const kubernetes = (overrides = {}) =>
  aCategory(7, 'Kubernetes', {
    parent_id: 3,
    status: 'proposed',
    item_count: 3,
    proposal_reason: "Plusieurs éléments portent sur l'orchestration de conteneurs.",
    ...overrides,
  });
const videoGuide = (overrides = {}) =>
  aContentType('video_guide', 'Guide vidéo', {
    status: 'proposed',
    has_template: false,
    item_count: 4,
    proposal_reason: "Vidéos pas à pas, différentes d'un tuto écrit.",
    ...overrides,
  });

describe('The review screen reads the review from the server, once per opening', () => {
  test('Pressing the block opens the review and reads it', async () => {
    const item = anItem({ analyzed_at: at('02:00') });
    const app = await renderApp({
      now: MONDAY,
      content: copyWithBlock({ items: [item] }),
      writes: (writes) => writes.answer(writeAnswers.ok(aReview({ items: [item] }))),
    });
    const syncsBefore = app.server.requests.length;

    await press(today().getByRole('button', { name: /^Revue de la nuit, / }));
    await settle();

    expect(app.pathname()).toBe('/review');
    expect(shownTab()).toBe('today');
    expect(headerTitles()).toContain(TITLE);
    expect(requested(app)).toEqual([['GET', '/api/review']]);
    expect(app.writes.requests[0]?.authorization).toBe(`Bearer ${TEST_TOKEN}`);
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
    expect(cardShown()).toBe(item.title);
  });

  test('Opening the review again reads it again', async () => {
    const app = await renderApp({
      now: MONDAY,
      content: copyWithBlock(),
      writes: (writes) => writes.answer(writeAnswers.ok(aReview()), writeAnswers.ok(aReview())),
    });
    const block = () => today().getByRole('button', { name: /^Revue de la nuit, / });
    await press(block());
    await settle();
    await act(async () => router.back());
    await settle();
    expect(app.pathname()).toBe('/');

    await press(block());
    await settle();

    expect(requested(app)).toEqual([
      ['GET', '/api/review'],
      ['GET', '/api/review'],
    ]);
  });
});

describe('The review says how many items were filed and since when', () => {
  test('The count and the date of the last review are said', async () => {
    await showReview(
      aReview({ items: analysed('02:00', '02:01', '02:02', '02:03', '02:04', '02:05') }),
    );

    expect(
      inReview().getByText('6 éléments rangés depuis ta revue de vendredi, 08:12'),
    ).toBeVisible();
  });

  test('The date of the last review follows the calendar day', async () => {
    const cases: [string, string][] = [
      ['2026-12-07T07:05:00+01:00', '1 élément rangé depuis ta revue de 07:05'],
      ['2026-12-06T22:30:00+01:00', "1 élément rangé depuis ta revue d'hier, 22:30"],
      ['2026-11-28T08:00:00+01:00', '1 élément rangé depuis ta revue du 28 novembre, 08:00'],
    ];
    for (const [last, text] of cases) {
      await showReview(aReview({ items: analysed('08:00'), last_review_at: last }));
      expect(inReview().getByText(text)).toBeVisible();
    }
  });

  test('A first review says so', async () => {
    await showReview(aReview({ items: analysed('01:00', '02:00', '03:00'), last_review_at: null }));

    expect(inReview().getByText('Ta première revue : 3 éléments rangés')).toBeVisible();
  });
});

describe('The proposals come first, each with its reason, its count and three gestures', () => {
  test('A proposed subcategory is shown with its root, count and reason', async () => {
    await showReview(aReview({ proposed_categories: [kubernetes()] }), {
      content: copyWithBlock({ categories: [aCategory(3, 'Infra & DevOps')] }),
    });

    const expectShown = () => {
      const card = proposal('category', 7);
      expect(card.getByText('Catégorie proposée')).toBeVisible();
      expect(card.getByText('Kubernetes')).toBeVisible();
      expect(card.getByText('Sous Infra & DevOps · 3 éléments')).toBeVisible();
      expect(
        card.getByText(quoted("Plusieurs éléments portent sur l'orchestration de conteneurs.")),
      ).toBeVisible();
      for (const verb of ['Accepter', 'Renommer', 'Fusionner']) {
        expect(card.getByRole('button', { name: `${verb} Kubernetes` })).toBeVisible();
        expect(card.getByText(verb)).toBeVisible();
      }
    };
    expectShown();
    await showAll();
    expect(inReview().getByText('Propositions')).toBeVisible();
    expectShown();
  });

  test('A proposed category under a subcategory shows the path above it', async () => {
    await showReview(aReview({ proposed_categories: [kubernetes()] }), {
      content: copyWithBlock({
        categories: [aCategory(9, 'Tech'), aCategory(3, 'Infra & DevOps', { parent_id: 9 })],
      }),
    });

    expect(
      proposal('category', 7).getByText('Sous Tech › Infra & DevOps · 3 éléments'),
    ).toBeVisible();
  });

  test('A proposed type is shown with its count alone', async () => {
    await showReview(aReview({ proposed_content_types: [videoGuide()] }));

    const expectShown = () => {
      const card = proposal('type', 'video_guide');
      expect(card.getByText('Type proposé')).toBeVisible();
      expect(card.getByText('Guide vidéo')).toBeVisible();
      expect(card.getByText('4 éléments')).toBeVisible();
      expect(
        card.getByText(quoted("Vidéos pas à pas, différentes d'un tuto écrit.")),
      ).toBeVisible();
      for (const verb of ['Accepter', 'Renommer', 'Fusionner']) {
        expect(card.getByRole('button', { name: `${verb} Guide vidéo` })).toBeVisible();
      }
      expect(today().queryByText(/fiche générique/)).toBeNull();
    };
    expectShown();
    await showAll();
    expectShown();
  });

  test('A proposed root category and a proposal without reason', async () => {
    await showReview(
      aReview({
        proposed_categories: [
          aCategory(9, 'Jardin', { status: 'proposed', item_count: 1, proposal_reason: null }),
        ],
      }),
    );

    const card = proposal('category', 9);
    expect(card.getByText('Jardin')).toBeVisible();
    expect(card.getByText('1 élément')).toBeVisible();
    expect(card.queryByText(/«/)).toBeNull();
  });

  test('Categories come before types, in the order answered', async () => {
    await showReview(
      aReview({
        items: [anItem({ title: 'Helm', analyzed_at: at('02:00') })],
        proposed_categories: [
          kubernetes(),
          aCategory(9, 'Jardin', { status: 'proposed', item_count: 1 }),
        ],
        proposed_content_types: [videoGuide()],
      }),
    );

    const order = ['proposal:category:7', 'proposal:category:9', 'proposal:type:video_guide'];
    expect((await passAll()).cards).toEqual([...order, 'Helm']);
    await showAll();
    expect(proposalOrder()).toEqual(order);
    expect(drawnBefore('Guide vidéo', 'Rangés cette nuit')).toBe(true);
  });

  test('Without any proposal there is no Propositions section', async () => {
    const items = analysed('02:00', '02:01');
    await showReview(aReview({ items }));

    expect(itemCard()).toBeVisible();
    await showAll();
    expect(inReview().queryByText('Propositions')).toBeNull();
    expect(rowTitles()).toHaveLength(2);
  });
});

describe('The items are listed latest analysis first, with their category, type and tags from the copy', () => {
  const helm = anItem({
    title: 'Helm',
    site_name: 'helm.sh',
    category_id: 7,
    content_type: 'tutorial',
    tag_ids: [1, 2],
    analyzed_at: at('02:01'),
  });
  const tatin = anItem({
    title: 'Tarte tatin',
    site_name: 'marmiton.org',
    category_id: 5,
    content_type: 'recipe',
    analyzed_at: at('02:00'),
  });
  const names = {
    categories: [
      aCategory(3, 'Infra & DevOps'),
      aCategory(7, 'Kubernetes', { parent_id: 3 }),
      aCategory(5, 'Cuisine'),
    ],
    contentTypes: [aContentType('tutorial', 'Tuto'), aContentType('recipe', 'Recette')],
    tags: [aTag(1, 'kubernetes'), aTag(2, 'helm')],
  };

  test('Items are listed in the order of the review with their names', async () => {
    await showList(aReview({ items: [helm, tatin] }), {
      content: copyWithBlock({ ...names, items: [tatin, helm] }),
    });

    expect(inReview().getByText('Rangés cette nuit')).toBeVisible();
    expect(rowTitles()).toEqual(['Helm', 'Tarte tatin']);
    const row = within(itemRow('Helm'));
    expect(row.getByText('Infra & DevOps › Kubernetes')).toBeVisible();
    expect(row.getByText('helm.sh · Tuto')).toBeVisible();
    expect(row.getByText('kubernetes')).toBeVisible();
    expect(row.getByText('helm')).toBeVisible();
  });

  test('A proposed category or type carries its badge', async () => {
    const guide = anItem({
      title: 'Guide des prompts',
      category_id: 5,
      content_type: 'video_guide',
      analyzed_at: at('02:00'),
    });
    await showList(aReview({ items: [helm, guide] }), {
      content: copyWithBlock({
        ...names,
        categories: [
          aCategory(3, 'Infra & DevOps'),
          aCategory(7, 'Kubernetes', { parent_id: 3, status: 'proposed' }),
          aCategory(5, 'Cuisine'),
        ],
        contentTypes: [aContentType('tutorial', 'Tuto'), videoGuide()],
        items: [helm, guide],
      }),
    });

    expect(within(itemRow('Helm')).getByText('Proposée')).toBeVisible();
    expect(within(itemRow('Helm')).queryByText('Proposé')).toBeNull();
    expect(within(itemRow('Guide des prompts')).getByText('Proposé')).toBeVisible();
    expect(within(itemRow('Guide des prompts')).queryByText('Proposée')).toBeNull();
  });

  test('An item not in the copy yet is listed as the review answered it', async () => {
    await showReview(aReview({ items: [tatin] }), {
      content: copyWithBlock({ categories: [aCategory(5, 'Cuisine')] }),
    });

    expect(cardShown()).toBe('Tarte tatin');
    expect(within(itemCard()!).getByText('Cuisine')).toBeVisible();
    expect(within(itemCard()!).getByText('Lire la fiche entière')).toBeVisible();
    await showAll();
    expect(within(itemRow('Tarte tatin')).getByText('Cuisine')).toBeVisible();
  });

  test('The other categories of an item are named in the review', async () => {
    const dev = aCategory(5, 'Dev');
    const helm = anItem({
      title: 'Helm',
      category_id: 7,
      secondary_category_ids: [5],
      analyzed_at: at('02:01'),
    });
    const late = anItem({
      title: 'Tarte tatin',
      category_id: 3,
      secondary_category_ids: [5],
      analyzed_at: at('02:00'),
    });
    await showReview(aReview({ items: [helm, late] }), {
      content: copyWithBlock({
        categories: [
          aCategory(3, 'Infra & DevOps'),
          aCategory(7, 'Kubernetes', { parent_id: 3 }),
          dev,
        ],
        items: [helm],
      }),
    });

    expect(cardShown()).toBe('Helm');
    expect(within(itemCard()!).getByText('Infra & DevOps › Kubernetes')).toBeVisible();
    expect(within(itemCard()!).getByText('Aussi dans Dev')).toBeVisible();
    await showAll();
    expect(within(itemRow('Helm')).getByText('Infra & DevOps › Kubernetes')).toBeVisible();
    expect(within(itemRow('Helm')).getByText('Aussi dans Dev')).toBeVisible();
    expect(itemRow('Helm').props.accessibilityLabel).toMatch(
      /^Helm, Infra & DevOps › Kubernetes, aussi dans Dev, /,
    );
    // Not in the copy yet: as the review answered it.
    expect(within(itemRow('Tarte tatin')).getByText('Aussi dans Dev')).toBeVisible();
  });

  test('A private item with a result is listed', async () => {
    const secret = anItem({
      title: 'Secret',
      is_private: true,
      category_id: 5,
      analyzed_at: at('02:00'),
    });
    await showReview(aReview({ items: [secret] }), {
      content: copyWithBlock({ categories: [aCategory(5, 'Cuisine')], items: [secret] }),
    });

    expect(within(itemCard()!).getByLabelText('Privé')).toBeVisible();
    await showAll();
    expect(within(itemRow('Secret')).getByLabelText('Privé')).toBeVisible();
  });

  test("Touching an item opens it in the Aujourd'hui tab", async () => {
    const app = await showList(aReview({ items: [helm] }), {
      content: copyWithBlock({ ...names, items: [{ ...helm, user_note: 'Ouvert' }] }),
    });

    await press(itemRow('Helm'));
    await settle();

    expect(app.pathname()).toBe(`/item/${helm.id}`);
    expect(shownTab()).toBe('today');
    expect(today().getByText('Ouvert')).toBeVisible();
    await act(async () => router.back());
    await settle();
    expect(app.pathname()).toBe('/review');
    expect(rowTitles()).toEqual(['Helm']);
  });
});

describe('The review screen says when it cannot show a review', () => {
  test('The review offline says so and can be read again', async () => {
    const app = await showReview(writeAnswers.noAnswer(), {
      writes: (writes) => writes.answer(writeAnswers.ok(aReview({ items: analysed('02:00') }))),
    });

    expect(inReview().getByText('Pas de réseau')).toBeVisible();
    expect(inReview().getByText(NO_NETWORK)).toBeVisible();
    expect(headerDone()).toBeNull();
    expect(today().queryByText('Tout voir')).toBeNull();
    expect(bottomDone()).toBeNull();

    await press(inReview().getByRole('button', { name: 'Réessayer' }));
    await settle();

    expect(requested(app)).toHaveLength(2);
    expect(itemCard()).toBeVisible();
    expect(inReview().queryByText('Pas de réseau')).toBeNull();
    expect(headerDone()).not.toBeNull();
  });

  test('A review without answer within 15 seconds is offline', async () => {
    const app = await showReview(writeAnswers.never());
    expect(inReview().queryByText('Pas de réseau')).toBeNull();

    await settle(15_000);

    expect(app.writes.requests[0]?.aborted).toBe(true);
    expect(inReview().getByText('Pas de réseau')).toBeVisible();
  });

  test('A refused token is shown on the screen', async () => {
    await showReview(writeAnswers.problem(401));

    expect(inReview().getByText('Accès refusé')).toBeVisible();
    expect(
      inReview().getByText(
        "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
      ),
    ).toBeVisible();
    expect(inReview().getByRole('button', { name: 'Réessayer' })).toBeVisible();
    expect(headerDone()).toBeNull();
  });

  test('A server error is shown with its status', async () => {
    await showReview(writeAnswers.problem(500));

    expect(inReview().getByText('Revue indisponible')).toBeVisible();
    expect(inReview().getByText('Le serveur a répondu HTTP 500.')).toBeVisible();
    expect(inReview().getByRole('button', { name: 'Réessayer' })).toBeVisible();
    expect(headerDone()).toBeNull();
  });
});

describe('An empty review says there is nothing new and can still be completed', () => {
  test('Nothing new is said and Terminer stays', async () => {
    await showReview(aReview());

    expect(inReview().getByText('Rien de neuf')).toBeVisible();
    expect(inReview().getByText('Aucun élément rangé depuis ta dernière revue.')).toBeVisible();
    expect(today().queryByText('Tout voir')).toBeNull();
    expect(itemCard()).toBeNull();
    expect(headerDone()).not.toBeNull();
  });

  test('Proposals without item are shown alone', async () => {
    await showReview(aReview({ proposed_categories: [kubernetes()] }));

    await pressCard('Plus tard');
    expect(cardShown()).toBeNull();
    expect(inReview().getByText('Aucun élément rangé depuis ta dernière revue.')).toBeVisible();

    await showAll();
    expect(inReview().getByText('Propositions')).toBeVisible();
    expect(proposal('category', 7).getByText('Kubernetes')).toBeVisible();
    expect(inReview().getByText('Aucun élément rangé depuis ta dernière revue.')).toBeVisible();
    expect(drawnBefore('Kubernetes', 'Aucun élément rangé depuis ta dernière revue.')).toBe(true);
    expect(inReview().queryByText('Rien de neuf')).toBeNull();
    expect(bottomDone()).not.toBeNull();
  });

  test('a first review with nothing says so', async () => {
    await showReview(aReview({ last_review_at: null, reviewed_until: null }));

    expect(inReview().getByText('Rien de neuf')).toBeVisible();
    expect(inReview().getByText("Aucun élément rangé pour l'instant.")).toBeVisible();
  });
});

describe('The review is drawn as its validated mockup', () => {
  const window = Dimensions.get('window');
  const colors = tokens.colors.light;
  afterEach(async () => {
    await act(async () => Dimensions.set({ window }));
  });

  test('the three gestures share one row, and wrap as soon as one would not be whole', async () => {
    await showReview(aReview({ proposed_categories: [kubernetes()] }));
    const row = () => proposal('category', 7).getByTestId('proposal-gestures');
    const buttons = () => proposal('category', 7).getAllByRole('button');

    for (const scale of [1, 1.353, 1.786]) {
      await act(async () => Dimensions.set({ window: { ...window, fontScale: scale } }));
      expect(styleOf(row())).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
      expect(buttons()).toHaveLength(3);
      for (const button of buttons()) {
        // As wide as its word at least: « Renommer » was cut in the middle.
        expect(styleOf(button).flexGrow).toBe(1);
        expect(styleOf(button).flexBasis).toBeUndefined();
      }
    }
  });

  test('a proposal has a warning edge and kicker, a treated one a success edge', async () => {
    const app = await showReview(aReview({ proposed_categories: [kubernetes()] }));
    const card = () => inReview().getByTestId('proposal:category:7');

    expect(styleOf(card())).toMatchObject({ borderLeftWidth: 4, borderLeftColor: colors.warning });
    expect(styleOf(proposal('category', 7).getByText('Catégorie proposée'))).toMatchObject({
      color: colors.warning,
    });

    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));
    await press(proposal('category', 7).getByRole('button', { name: 'Accepter Kubernetes' }));
    await settle();
    expect(styleOf(card())).toMatchObject({ borderLeftWidth: 4, borderLeftColor: colors.success });
    expect(styleOf(proposal('category', 7).getByText('✓ Acceptée'))).toMatchObject({
      color: colors.success,
    });
  });

  test('the texts of a proposal are one element, its buttons apart', async () => {
    await showReview(aReview({ proposed_categories: [kubernetes()] }), {
      content: copyWithBlock({ categories: [aCategory(3, 'Infra & DevOps')] }),
    });

    const texts = proposal('category', 7).getByLabelText(
      "Catégorie proposée : Kubernetes, Sous Infra & DevOps, 3 éléments, Plusieurs éléments portent sur l'orchestration de conteneurs.",
    );
    expect(texts.props.accessible).toBe(true);
    expect(within(texts).queryAllByRole('button')).toHaveLength(0);
    expect(proposal('category', 7).getAllByRole('button')).toHaveLength(3);
  });

  test('the badges of an item are in the warning colour, as on the shelves', async () => {
    const helm = anItem({
      title: 'Helm',
      category_id: 7,
      content_type: 'video_guide',
      analyzed_at: at('02:00'),
    });
    await showList(aReview({ items: [helm] }), {
      content: copyWithBlock({
        categories: [aCategory(3, 'Infra'), kubernetes()],
        contentTypes: [videoGuide()],
        items: [helm],
      }),
    });

    for (const badge of ['Proposée', 'Proposé']) {
      expect(styleOf(within(itemRow('Helm')).getByText(badge))).toMatchObject({
        color: colors.warning,
      });
    }
  });

  test('the tags of an item are chips, and its title is cut as in the library', async () => {
    const helm = anItem({ title: 'Helm', tag_ids: [1, 2], analyzed_at: at('02:00') });
    await showList(aReview({ items: [helm] }), {
      content: copyWithBlock({ tags: [aTag(1, 'kubernetes'), aTag(2, 'helm')], items: [helm] }),
    });

    const chips = within(itemRow('Helm')).getAllByTestId('review-tag');
    expect(chips.map((chip) => within(chip).getByText(/./).props.children)).toEqual([
      'helm',
      'kubernetes',
    ]);
    for (const chip of chips) {
      expect(styleOf(chip)).toMatchObject({ backgroundColor: colors.border });
    }
    const lines = () => within(itemRow('Helm')).getByText('Helm').props.numberOfLines;
    for (const [scale, expected] of [
      [1, 3],
      [1.353, 3],
      [1.786, undefined],
    ] as const) {
      await act(async () => Dimensions.set({ window: { ...window, fontScale: scale } }));
      expect(lines()).toBe(expected);
    }
  });

  test('Proposals without item at a first review are shown alone', async () => {
    await showReview(
      aReview({ proposed_categories: [kubernetes()], last_review_at: null, reviewed_until: null }),
    );

    await pressCard('Plus tard');
    for (const show of [async () => undefined, showAll]) {
      await show();
      expect(inReview().getByText("Aucun élément rangé pour l'instant.")).toBeVisible();
      expect(inReview().queryByText('Aucun élément rangé depuis ta dernière revue.')).toBeNull();
    }
    // In the list, nothing enters.
    expect(inReview().getByText("Aucun élément rangé pour l'instant.")).toBeVisible();
  });

  test('the review being read is said', async () => {
    await showReview(writeAnswers.never());

    expect(inReview().getByLabelText('Chargement de la revue…')).toBeVisible();
  });

  test('an answer that is not a review is a failed read', async () => {
    await showReview(writeAnswers.ok({ ...aReview(), reviewed_until: 42 }));

    expect(inReview().getByText('Revue indisponible')).toBeVisible();
    expect(inReview().getByText('Le serveur a répondu HTTP 200.')).toBeVisible();
  });
});
