import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { AccessibilityInfo } from 'react-native';

import * as mergeEvents from '@/features/classification/mergeEvents';
import {
  aCategory,
  aContentType,
  anItem,
  lastPage,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  answerPrompt,
  press,
  pressAlertButton,
  promptsShown,
  renderApp,
  settle,
} from '@/testing/renderApp';
import { aReview, type Review } from '@/testing/review';

import {
  at,
  bottomDone,
  cardShown,
  copyWithBlock,
  headerDone,
  inReview,
  itemCard,
  itemRow,
  MONDAY,
  pressCard,
  proposal,
  requested,
  sentWrites,
  showAll,
  showCards,
  showList,
  showReview,
  today,
} from './__fixtures__/review';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const NAME_TAKEN = 'urn:hippo:problem:name-taken';

const infra = () => aCategory(3, 'Infra & DevOps', { item_count: 2 });
const kubernetes = (overrides = {}) =>
  aCategory(7, 'Kubernetes', { parent_id: 3, status: 'proposed', item_count: 3, ...overrides });
const tuto = () => aContentType('tutorial', 'Tuto', { item_count: 5 });
const videoGuide = (overrides = {}) =>
  aContentType('video_guide', 'Guide vidéo', {
    status: 'proposed',
    has_template: false,
    item_count: 4,
    ...overrides,
  });
const helm = anItem({ title: 'Helm', category_id: 7, analyzed_at: at('02:01') });

/** A copy holding the proposals and Helm, and a review answering them. */
function proposals(): { content: PageContent; review: Review } {
  return {
    content: copyWithBlock({
      categories: [infra(), kubernetes()],
      contentTypes: [tuto(), videoGuide()],
      items: [helm],
    }),
    review: aReview({
      items: [helm],
      proposed_categories: [kubernetes()],
      proposed_content_types: [videoGuide()],
    }),
  };
}

/** The list of that review: both proposals and Helm at once. */
async function showProposals() {
  const { content, review } = proposals();
  return showList(review, { content });
}

/** That review on the card of one of its proposals. */
async function showProposalCard(kind: 'category' | 'type') {
  const { content, review } = proposals();
  const app = await showReview(review, { content });
  if (kind === 'type') {
    await pressCard('Plus tard');
  }
  return app;
}

const button = (verb: string, name: string) =>
  inReview().getByRole('button', { name: `${verb} ${name}` });
const lastAlert = () => alertsShown().at(-1);
const lastPrompt = () => promptsShown().at(-1);
const threeButtons = (kind: 'category' | 'type', id: number | string, name: string) =>
  ['Accepter', 'Renommer', 'Fusionner'].every(
    (verb) => proposal(kind, id).queryByRole('button', { name: `${verb} ${name}` }) !== null,
  );

describe('The review screen reads the review from the server, once per opening', () => {
  test('A gesture does not read the review again', async () => {
    const app = await showProposals();
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));
    app.server.answer(
      answers.page(lastPage({ categories: [kubernetes({ status: 'active' })] }, 'T5')),
    );

    await press(button('Accepter', 'Kubernetes'));
    await settle();

    expect(requested(app).filter(([method]) => method === 'GET')).toHaveLength(1);
  });

  test('Coming back from an item keeps the review as shown', async () => {
    const app = await showProposals();
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));
    await press(button('Accepter', 'Kubernetes'));
    await settle();

    await press(itemRow('Helm'));
    await settle();
    expect(app.pathname()).toBe(`/item/${helm.id}`);
    await act(async () => router.back());
    await settle();

    expect(app.pathname()).toBe('/review');
    expect(within(itemRow('Helm')).getByText('Helm')).toBeVisible();
    expect(proposal('category', 7).getByText('✓ Acceptée')).toBeVisible();
    expect(requested(app).filter(([method]) => method === 'GET')).toHaveLength(1);
  });
});

describe('Accepting a proposal is one gesture that stays shown', () => {
  test('Accepting a proposed category marks it accepted', async () => {
    const app = await showProposalCard('category');
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;

    await press(button('Accepter', 'Kubernetes'));
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.ok(kubernetes({ status: 'active' })));
    await settle();

    expect(sentWrites(app)).toEqual([['PATCH', '/api/categories/7', { status: 'active' }]]);
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
    expect(proposal('category', 7).getByText('✓ Acceptée')).toBeVisible();
    expect(proposal('category', 7).getByText('Kubernetes')).toBeVisible();
    expect(proposal('category', 7).queryAllByRole('button')).toHaveLength(0);
  });

  test('Accepting a proposed type marks it accepted', async () => {
    const app = await showProposalCard('type');
    app.writes.answer(writeAnswers.ok(videoGuide({ status: 'active' })));

    await press(button('Accepter', 'Guide vidéo'));
    await settle();

    expect(sentWrites(app)).toEqual([
      ['PATCH', '/api/content-types/video_guide', { status: 'active' }],
    ]);
    expect(proposal('type', 'video_guide').getByText('✓ Accepté')).toBeVisible();
  });

  test('A treated proposal stays after the sync', async () => {
    const app = await showProposals();
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));
    await press(button('Accepter', 'Kubernetes'));
    await settle();

    await app.syncs({ categories: [kubernetes({ status: 'active' })] });

    expect(inReview().getByText('Propositions')).toBeVisible();
    expect(proposal('category', 7).getByText('✓ Acceptée')).toBeVisible();
  });
});

describe('The items are listed latest analysis first, with their category, type and tags from the copy', () => {
  test('The cards follow the copy after a gesture', async () => {
    const app = await showProposals();
    expect(within(itemRow('Helm')).getByText('Proposée')).toBeVisible();
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));
    app.server.answer(
      answers.page(
        lastPage(
          { categories: [kubernetes({ status: 'active' })], lastReviewAt: '2026-12-04T07:12:00Z' },
          'T5',
        ),
      ),
    );

    await press(button('Accepter', 'Kubernetes'));
    await settle();

    expect(within(itemRow('Helm')).queryByText('Proposée')).toBeNull();
    await showCards();
    await pressCard('Suivante');
    await pressCard('Plus tard');
    expect(cardShown()).toBe('Helm');
    expect(within(itemCard()!).getByText('Kubernetes', { exact: false })).toBeVisible();
    expect(within(itemCard()!).queryByText('Proposée')).toBeNull();
  });
});

describe('Renaming a proposal accepts it in one native prompt', () => {
  test('Renaming a proposed category sends its name and accepts it', async () => {
    const app = await showProposalCard('category');
    app.writes.answer(
      writeAnswers.ok(kubernetes({ name: 'Conteneurs & Kubernetes', status: 'active' })),
    );

    await press(button('Renommer', 'Kubernetes'));
    expect(lastPrompt()).toMatchObject({
      title: 'Renommer et accepter',
      message: "Le nouveau nom est lu par l'IA pour ranger tes éléments.",
      defaultValue: 'Kubernetes',
    });
    expect(lastPrompt()?.buttons.map((b) => b.text)).toEqual(['Annuler', 'Accepter']);
    await answerPrompt('Conteneurs & Kubernetes', 'Accepter');
    await settle();

    expect(sentWrites(app)).toEqual([
      ['PATCH', '/api/categories/7', { name: 'Conteneurs & Kubernetes', status: 'active' }],
    ]);
    expect(proposal('category', 7).getByText('✓ Renommée et acceptée')).toBeVisible();
    expect(proposal('category', 7).getByText('Kubernetes → Conteneurs & Kubernetes')).toBeVisible();
  });

  test('Renaming a proposed type has no sentence about the AI', async () => {
    const app = await showProposalCard('type');
    app.writes.answer(writeAnswers.ok(videoGuide({ name: 'Tuto vidéo', status: 'active' })));

    await press(button('Renommer', 'Guide vidéo'));
    expect(lastPrompt()?.message).toBeUndefined();
    await answerPrompt('Tuto vidéo', 'Accepter');
    await settle();

    expect(sentWrites(app)).toEqual([
      ['PATCH', '/api/content-types/video_guide', { name: 'Tuto vidéo', status: 'active' }],
    ]);
    expect(proposal('type', 'video_guide').getByText('✓ Renommé et accepté')).toBeVisible();
    expect(proposal('type', 'video_guide').getByText('Guide vidéo → Tuto vidéo')).toBeVisible();
  });

  test('The name unchanged accepts only', async () => {
    const stored = kubernetes({ name: 'Kubernetes\nOps' });
    const app = await showReview(aReview({ proposed_categories: [stored] }), {
      content: copyWithBlock({ categories: [infra(), stored] }),
    });
    app.writes.answer(writeAnswers.ok({ ...stored, status: 'active' }));

    await press(button('Renommer', 'Kubernetes Ops'));
    expect(lastPrompt()?.defaultValue).toBe('Kubernetes Ops');
    await answerPrompt('Kubernetes Ops', 'Accepter');
    await settle();

    expect(sentWrites(app)).toEqual([['PATCH', '/api/categories/7', { status: 'active' }]]);
    expect(proposal('category', 7).getByText('✓ Acceptée')).toBeVisible();
  });

  test('A blank name or a cancelled prompt sends nothing', async () => {
    const app = await showProposalCard('category');

    await press(button('Renommer', 'Kubernetes'));
    await answerPrompt('   ', 'Accepter');
    await press(button('Renommer', 'Kubernetes'));
    await answerPrompt('Autre', 'Annuler');
    await settle();

    expect(sentWrites(app)).toEqual([]);
    expect(threeButtons('category', 7, 'Kubernetes')).toBe(true);
  });

  test('A name too long is said before sending', async () => {
    const app = await showProposals();

    await press(button('Renommer', 'Kubernetes'));
    await answerPrompt('k'.repeat(51), 'Accepter');
    expect(lastAlert()?.title).toBe('50 caractères au plus.');
    await press(button('Renommer', 'Guide vidéo'));
    await answerPrompt('v'.repeat(41), 'Accepter');
    expect(lastAlert()?.title).toBe("Le nom d'un type a 40 caractères au plus.");
    await settle();

    expect(sentWrites(app)).toEqual([]);
  });

  test('A name already taken is said and changes nothing', async () => {
    const app = await showProposalCard('category');
    app.writes.answer(writeAnswers.problem(409, NAME_TAKEN));
    const syncsBefore = app.server.requests.length;

    await press(button('Renommer', 'Kubernetes'));
    await answerPrompt('Infra', 'Accepter');
    await settle();

    expect(lastAlert()?.title).toBe('Ce nom est déjà pris. Pour réunir les deux, fusionne-les.');
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
    expect(threeButtons('category', 7, 'Kubernetes')).toBe(true);
  });
});

describe("Merging a proposal goes through the library's merge sheet and stays shown", () => {
  const targets = () => within(screen.getByTestId('merge-targets'));
  const target = (name: string) =>
    targets().getByRole('button', { name: new RegExp(`^${name}, \\d+ éléments?$`) });

  test('Merging a proposed type shows where it went', async () => {
    const app = await showProposalCard('type');
    app.writes.answer(writeAnswers.ok(tuto()));

    await press(button('Fusionner', 'Guide vidéo'));
    expect(app.pathname()).toBe('/merge/type/video_guide');
    await press(target('Tuto'));
    await pressAlertButton('Fusionner');
    await settle();

    expect(sentWrites(app)).toEqual([
      ['POST', '/api/content-types/video_guide/merge', { target_key: 'tutorial' }],
    ]);
    expect(app.pathname()).toBe('/review');
    const card = proposal('type', 'video_guide');
    expect(card.getByText('✓ Fusionné')).toBeVisible();
    expect(card.getByText('Guide vidéo → Tuto')).toBeVisible();
    expect(card.getByText('4 éléments passés dans Tuto')).toBeVisible();
  });

  test('Merging a proposed category shows where it went', async () => {
    const app = await showProposalCard('category');
    app.writes.answer(writeAnswers.ok(infra()));

    await press(button('Fusionner', 'Kubernetes'));
    await press(target('Infra & DevOps'));
    await pressAlertButton('Fusionner');
    await settle();

    expect(sentWrites(app)).toEqual([['POST', '/api/categories/7/merge', { target_id: 3 }]]);
    const card = proposal('category', 7);
    expect(card.getByText('✓ Fusionnée')).toBeVisible();
    expect(card.getByText('Kubernetes → Infra & DevOps')).toBeVisible();
    expect(card.getByText('3 éléments passés dans Infra & DevOps')).toBeVisible();
  });

  test('A cancelled merge leaves the proposal as it was', async () => {
    const app = await showProposalCard('type');

    await press(button('Fusionner', 'Guide vidéo'));
    await press(target('Tuto'));
    await pressAlertButton('Annuler');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();

    expect(app.pathname()).toBe('/review');
    expect(sentWrites(app)).toEqual([]);
    expect(threeButtons('type', 'video_guide', 'Guide vidéo')).toBe(true);
  });

  test('a review opened twice listens once to the merges', async () => {
    let listening = 0;
    const subscribe = mergeEvents.onMerged;
    jest.spyOn(mergeEvents, 'onMerged').mockImplementation((listener) => {
      listening += 1;
      const unsubscribe = subscribe(listener);
      return () => {
        listening -= 1;
        unsubscribe();
      };
    });
    const { content, review } = proposals();
    const app = await renderApp({
      now: MONDAY,
      content,
      writes: (writes) =>
        writes.answer(writeAnswers.ok(review), writeAnswers.ok(review), writeAnswers.ok(tuto())),
    });
    const block = () => today().getByRole('button', { name: /^Revue de la nuit, / });
    await press(block());
    await settle();
    await act(async () => router.back());
    await settle();
    await press(block());
    await settle();
    expect(listening).toBe(1);
    await showAll();

    await press(button('Fusionner', 'Guide vidéo'));
    await press(target('Tuto'));
    await pressAlertButton('Fusionner');
    await settle();

    expect(app.pathname()).toBe('/review');
    expect(inReview().getAllByText('✓ Fusionné')).toHaveLength(1);
    await act(async () => router.back());
    await settle();
    expect(listening).toBe(0);
  });
});

describe('A proposal gesture is online only, one at a time, and its refusal is said', () => {
  test('A gesture without network is refused and changes nothing', async () => {
    const app = await showProposalCard('category');
    app.writes.answer(writeAnswers.noAnswer());

    await press(button('Accepter', 'Kubernetes'));
    await settle();

    expect(lastAlert()).toMatchObject({
      title: 'Pas de réseau',
      message: 'Ce changement se fait sur le serveur. Réessaie une fois connecté.',
    });
    expect(threeButtons('category', 7, 'Kubernetes')).toBe(true);
    const sent = app.writes.requests.length;
    await settle(60_000);
    expect(app.writes.requests).toHaveLength(sent);
  });

  test('A proposal removed meanwhile is said', async () => {
    const app = await showProposalCard('type');
    app.writes.answer(writeAnswers.problem(404));

    await press(button('Accepter', 'Guide vidéo'));
    await settle();

    expect(lastAlert()?.title).toBe("Ce type n'existe plus.");
    expect(threeButtons('type', 'video_guide', 'Guide vidéo')).toBe(true);
  });

  test('Gestures wait for the write in progress', async () => {
    const app = await showProposals();
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await press(button('Accepter', 'Kubernetes'));

    expect(inReview().getByText('Envoi au serveur…')).toBeVisible();
    for (const verb of ['Accepter', 'Renommer', 'Fusionner']) {
      expect(button(verb, 'Guide vidéo')).toBeDisabled();
    }
    expect(headerDone()).toBeDisabled();
    expect(bottomDone()).toBeDisabled();
    await fireEvent.press(button('Accepter', 'Guide vidéo'));
    await settle();
    expect(sentWrites(app)).toHaveLength(1);

    held.release(writeAnswers.ok(kubernetes({ status: 'active' })));
    await settle();
    expect(sentWrites(app)).toHaveLength(1);
    expect(inReview().queryByText('Envoi au serveur…')).toBeNull();
  });
});

describe('A done gesture is announced', () => {
  const announced = () =>
    jest
      .mocked(AccessibilityInfo.announceForAccessibility)
      .mock.calls.map(([text]) => text)
      .filter((text) => text !== 'Envoi au serveur…');

  beforeEach(() => {
    // React Native's jest setup makes it a jest function already: its calls are cleared here.
    jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined)
      .mockClear();
  });

  test('an accept, a rename and a merge say what was done', async () => {
    const app = await showProposals();
    app.writes.answer(
      writeAnswers.ok(kubernetes({ name: 'Conteneurs', status: 'active' })),
      writeAnswers.ok(tuto()),
    );

    await press(button('Renommer', 'Kubernetes'));
    await answerPrompt('Conteneurs', 'Accepter');
    await settle();
    await press(button('Fusionner', 'Guide vidéo'));
    await press(
      within(screen.getByTestId('merge-targets')).getByRole('button', { name: /^Tuto, / }),
    );
    await pressAlertButton('Fusionner');
    await settle();

    expect(announced()).toEqual([
      'Kubernetes renommée Conteneurs et acceptée',
      'Guide vidéo fusionné dans Tuto',
    ]);
  });

  test('a refused gesture announces nothing', async () => {
    const app = await showProposalCard('category');
    app.writes.answer(writeAnswers.problem(404));

    await press(button('Accepter', 'Kubernetes'));
    await settle();

    expect(announced()).toEqual([]);
  });

  test('an accept says it', async () => {
    const app = await showProposalCard('category');
    app.writes.answer(writeAnswers.ok(kubernetes({ status: 'active' })));

    await press(button('Accepter', 'Kubernetes'));
    await settle();

    expect(announced()).toEqual(['Kubernetes acceptée']);
  });
});
