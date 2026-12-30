// The card of a proposal (review-screen, news-screens design D5, D6): the items it is about in their fan, and
// its name changed on it, on the app's real routes and the real engine of Reanimated. Fictitious items.
import { drawnStyle, resetReducedMotion } from '@/testing/motion';
// What moves here and on Aujourd'hui, under the review.
import '@/features/covers/CoverImage';
import '@/features/today/scene/SceneStrip';
import '@/features/today/scene/TodayScene';
import '@/features/today/usePageScroll';
import '@/ui/art/InkStroke';
import '@/ui/art/InkThread';
import '@/ui/motion/CardDeck';
import '@/ui/motion/ElasticReveal';
import '@/ui/motion/Pressable';
import '@/ui/motion/TrackedScrollView';
import '@/ui/Screen';
import './ProposalFan';

// After what is above, which has the real engine by then: `renderApp` loads a library that puts the
// mock back for what is loaded after it.
import { act, fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, ScrollView, StyleSheet, type ViewProps } from 'react-native';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import {
  aCategory,
  aContentType,
  anItem,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { letGo, takeCard } from '@/testing/pan';
import {
  alertsShown,
  answerPrompt,
  moveKeyboard,
  press,
  pressAlertButton,
  promptsShown,
  settle,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';

import {
  at,
  cardShown,
  copyWithBlock,
  inReview,
  pressCard,
  proposal,
  sentWrites,
  showAll,
  showReview,
} from './__fixtures__/review';

jest.unmock('react-native-reanimated');

beforeEach(async () => {
  resetReducedMotion();
  await setFontScale(1);
});

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

const hidden = { includeHiddenElements: true };
const NAME_TAKEN = 'urn:hippo:problem:name-taken';
const AI = "Le nouveau nom est lu par l'IA pour ranger tes éléments.";

const kubernetes = (count: number) =>
  aCategory(7, 'Kubernetes', { status: 'proposed', item_count: count });
const videoGuide = (count: number) =>
  aContentType('video_guide', 'Guide vidéo', {
    status: 'proposed',
    has_template: false,
    item_count: count,
  });
/** Items of a proposal, the latest first. */
const items = (count: number, of: Partial<Item>) =>
  Array.from({ length: count }, (_, i) =>
    anItem({
      title: `Titre ${i + 1}`,
      created_at: `2026-12-0${7 - Math.min(i, 6)}T01:00:00Z`,
      cover: i === 1 ? null : { id: `C${i}`, width: 800, height: 600 },
      ...of,
    } as Partial<Item>),
  );

type Shown = { count?: number; held?: number; kind?: 'category' | 'type' };

/** The review on the card of a proposal of `count` items, `held` of them in the copy. */
async function showCard({ count = 3, held = count, kind = 'category' }: Shown = {}) {
  const isCategory = kind === 'category';
  const shown = items(held, isCategory ? { category_id: 7 } : { content_type: 'video_guide' });
  const analysed = anItem({ title: 'Analysé', analyzed_at: at('02:00') });
  const proposed = isCategory
    ? { proposed_categories: [kubernetes(count)] }
    : { proposed_content_types: [videoGuide(count)] };
  const app = await showReview(aReview({ items: [analysed], ...proposed }), {
    content: copyWithBlock({
      items: [analysed, ...shown],
      categories: isCategory ? [kubernetes(count)] : [],
      contentTypes: isCategory ? [] : [aContentType('tutorial', 'Tuto'), videoGuide(count)],
    }),
  });
  await settle();
  return app;
}

/** A proposed category, then a proposed type of two items. */
async function showTwo() {
  const analysed = anItem({ title: 'Analysé', analyzed_at: at('02:00') });
  return showReview(
    aReview({
      items: [analysed],
      proposed_categories: [kubernetes(2)],
      proposed_content_types: [videoGuide(2)],
    }),
    {
      content: copyWithBlock({
        items: [analysed, ...items(2, { content_type: 'video_guide' })],
        categories: [kubernetes(2)],
        contentTypes: [videoGuide(2)],
      }),
    },
  );
}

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

const card = (kind: 'category' | 'type' = 'category') =>
  proposal(kind, kind === 'category' ? 7 : 'video_guide');
const covers = () => inReview().queryAllByTestId('fan-cover', hidden);
/** How each cover is turned, the latest item first. */
const turns = () =>
  covers()
    .map((cover) => {
      const steps = drawnStyle(cover).transform as unknown as { rotate?: string }[];
      return parseFloat(steps.find(({ rotate }) => rotate !== undefined)?.rotate ?? '');
    })
    .reverse();
const named = () =>
  inReview()
    .queryAllByText(/^(Titre \d|et \d+ autres?$)/, hidden)
    .map((text) => String(text.props.children));
const label = () =>
  String(
    within(inReview().getByTestId(/^proposal:/)).getByLabelText(/proposée?|cceptée? : /).props
      .accessibilityLabel,
  );
const field = () => inReview().getByTestId('proposal-name');
/** How much of the look of the card that says this is drawn: 1 once it has taken its place (`Turned`). */
const drawnWith = (text: string, kind?: 'category' | 'type') => {
  const look = card(kind)
    .getAllByTestId('turned')
    .find((one) => within(one).queryByText(text) !== null);
  return look === undefined ? null : drawnStyle(look).opacity;
};
const button = (name: string) => inReview().getByRole('button', { name });
const type = (text: string) => fireEvent.changeText(field(), text);
const three = () =>
  ['Accepter', 'Renommer', 'Fusionner'].every(
    (verb) => inReview().queryByRole('button', { name: `${verb} Kubernetes` }) !== null,
  );

describe('The card of a proposal shows the items it is about', () => {
  test('A proposed category shows its items in a fan', async () => {
    await showCard({ count: 7 });
    await settle(1_000);

    expect(covers()).toHaveLength(5);
    expect(turns()).toEqual([14, 7, 0, -7, -14]);
    // One without a cover, by its pattern alone.
    expect(within(covers().at(-2)!).queryByTestId('cover-image', hidden)).toBeNull();
    expect(within(covers().at(-1)!).getByTestId('cover-image', hidden)).toBeTruthy();
    expect(named()).toEqual(['Titre 1', 'Titre 2', 'Titre 3', 'et 4 autres']);
    expect(label()).toMatch(
      /^Catégorie proposée : Kubernetes, .*Titre 1, Titre 2, Titre 3, et 4 autres$/,
    );
    expect(inReview().queryByTestId('proposal-fan')).toBeNull();
  });

  test('A proposed type shows its items', async () => {
    await showCard({ count: 2, kind: 'type' });

    expect(covers()).toHaveLength(2);
    expect(named()).toEqual(['Titre 1', 'Titre 2']);
  });

  test('A proposal whose items are not in the copy shows none', async () => {
    await showCard({ count: 3, held: 0 });

    expect(covers()).toEqual([]);
    expect(named()).toEqual([]);
    expect(three()).toBe(true);
  });

  test('Large texts have the titles without the pictures', async () => {
    await showCard({ count: 2 });
    await setFontScale(3.1);
    expect(covers()).toEqual([]);
    expect(named()).toEqual(['Titre 1', 'Titre 2']);

    await setFontScale(1);
    await showAll();
    expect(covers()).toEqual([]);
    expect(named()).toEqual(['Titre 1', 'Titre 2']);
  });

  test('The fan is open at once with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await showCard({ count: 3 });

    expect(turns()).toEqual([7, 0, -7]);
  });

  test('behind another card, the covers wait in their pile', async () => {
    await showTwo();
    await settle(1_000);
    expect(turns()).toEqual([0, 0]);

    await pressCard('Plus tard');
    await settle(1_000);
    expect(cardShown()).toBe('proposal:type:video_guide');
    expect(turns()).toEqual([3.5, -3.5]);
  });

  test('What was accepted keeps its fan', async () => {
    const app = await showCard({ count: 3 });
    app.writes.answer(writeAnswers.ok({ ...kubernetes(3), status: 'active' }));

    await press(button('Accepter Kubernetes'));
    await settle();

    expect(drawnWith('✓ Acceptée')).toBe(1);
    expect(covers()).toHaveLength(3);
    // However long after: it is not read again.
    await pressCard('Suivante');
    await settle(10 * 60_000);
    await press(screen.getByRole('button', { name: 'Précédente' }));
    await settle(1_000);
    expect(covers()).toHaveLength(3);
  });

  test('a proposal merged keeps its fan once its items are elsewhere in the copy', async () => {
    const app = await showCard({ count: 2, kind: 'type' });
    app.writes.answer(writeAnswers.ok(aContentType('tutorial', 'Tuto', { item_count: 2 })));

    await press(button('Fusionner Guide vidéo'));
    await press(
      within(screen.getByTestId('merge-targets')).getByRole('button', { name: /^Tuto, / }),
    );
    await pressAlertButton('Fusionner');
    await settle();
    await app.syncs({ deletedContentTypes: ['video_guide'] });

    expect(drawnWith('✓ Fusionné', 'type')).toBe(1);
    expect(covers()).toHaveLength(2);
  });
});

describe('The name of a proposal is changed on its card', () => {
  test('A name changed on the card is sent once with its acceptance', async () => {
    const app = await showCard();
    app.writes.answer(writeAnswers.ok({ ...kubernetes(3), name: 'Conteneurs', status: 'active' }));

    await press(inReview().getByTestId('proposal-title'));
    expect(field().props.value).toBe('Kubernetes');
    expect(field().props.autoFocus).toBe(true);
    expect(card().getByText(AI)).toBeVisible();
    await type('Conteneurs');
    await press(button('Accepter ce nom'));
    await settle();

    expect(promptsShown()).toEqual([]);
    expect(sentWrites(app)).toEqual([
      ['PATCH', '/api/categories/7', { name: 'Conteneurs', status: 'active' }],
    ]);
    expect(drawnWith('✓ Renommée et acceptée')).toBe(1);
    expect(drawnWith('Kubernetes → Conteneurs')).toBe(1);
    expect(inReview().queryByTestId('proposal-name')).toBeNull();
  });

  test('The name left as it was accepts only', async () => {
    const app = await showCard({ kind: 'type' });
    app.writes.answer(writeAnswers.ok({ ...videoGuide(3), status: 'active' }));

    await press(button('Renommer Guide vidéo'));
    expect(inReview().queryByText(AI)).toBeNull();
    await press(button('Accepter ce nom'));
    await settle();

    expect(sentWrites(app)).toEqual([
      ['PATCH', '/api/content-types/video_guide', { status: 'active' }],
    ]);
  });

  test('Nothing is sent for a blank name nor after Annuler', async () => {
    const app = await showCard();

    await press(button('Renommer Kubernetes'));
    await type('   ');
    await press(button('Accepter ce nom'));
    await press(button('Annuler'));
    await settle();

    expect(sentWrites(app)).toEqual([]);
    expect(card().getByText('Kubernetes')).toBeVisible();
    expect(three()).toBe(true);
  });

  test('A name too long is said under the field', async () => {
    const app = await showCard();
    const announced = jest.mocked(AccessibilityInfo.announceForAccessibility);

    await press(button('Renommer Kubernetes'));
    await type('k'.repeat(51));
    announced.mockClear();
    await press(button('Accepter ce nom'));

    expect(card().getByText('50 caractères au plus.')).toBeVisible();
    expect(announced.mock.calls).toEqual([['50 caractères au plus.']]);
    expect(alertsShown()).toEqual([]);
    expect(sentWrites(app)).toEqual([]);
  });

  test('A name already taken keeps what was typed', async () => {
    const app = await showCard();
    app.writes.answer(writeAnswers.problem(409, NAME_TAKEN));

    await press(button('Renommer Kubernetes'));
    await type('Infra');
    await press(button('Accepter ce nom'));
    await settle();

    expect(alertsShown().at(-1)?.title).toBe(
      'Ce nom est déjà pris. Pour réunir les deux, fusionne-les.',
    );
    expect(field().props.value).toBe('Infra');
  });

  test('A card whose name is changed is not taken by a finger', async () => {
    await showCard();
    await press(button('Renommer Kubernetes'));

    await expect(takeCard(0.6)).rejects.toThrow();
    expect(cardShown()).toBe('proposal:category:7');

    await press(button('Annuler'));
    await takeCard(0.6);
    await letGo();
    await act(async () => jest.advanceTimersByTime(1_000));
    expect(cardShown()).toBe('Analysé');
  });

  test('a name is kept when the server cannot be reached', async () => {
    const app = await showCard();
    app.writes.networkOff = true;

    await press(button('Renommer Kubernetes'));
    await type('Conteneurs');
    await press(button('Accepter ce nom'));
    await settle(15_000);

    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');
    expect(field().props.value).toBe('Conteneurs');
  });

  test('at the accessibility text sizes, the card asks in the native prompt', async () => {
    const app = await showCard();
    await setFontScale(1.786);
    app.writes.answer(writeAnswers.ok({ ...kubernetes(3), name: 'Conteneurs', status: 'active' }));

    await press(button('Renommer Kubernetes'));
    expect(inReview().queryByTestId('proposal-name')).toBeNull();
    expect(promptsShown().at(-1)?.title).toBe('Renommer et accepter');
    await answerPrompt('Conteneurs', 'Accepter');
    await settle();

    expect(drawnWith('✓ Renommée et acceptée')).toBe(1);
  });

  test('the keyboard has its room under the card while a name is changed, and only then', async () => {
    await showCard();
    const page = () => screen.getByTestId('review-screen');
    const room = () => Number(StyleSheet.flatten(page().props.contentContainerStyle).paddingBottom);
    const before = room();
    await moveKeyboard(336);
    expect(room()).toBe(before);

    await press(button('Renommer Kubernetes'));
    expect(room()).toBeGreaterThanOrEqual(336);
    // Both would move the page: conventions, « Clavier au-dessus d'une feuille ».
    expect(page().props.automaticallyAdjustKeyboardInsets).toBeFalsy();

    const { prototype } = ScrollView as unknown as { prototype: { scrollTo: () => void } };
    const scrollTo = jest.spyOn(prototype, 'scrollTo').mockClear();
    await press(button('Annuler'));
    expect(room()).toBe(before);
    // Back to its top.
    expect(scrollTo.mock.calls).toEqual([[{ y: expect.any(Number), animated: true }]]);
  });

  test('VoiceOver goes back to the card once its name is no longer changed', async () => {
    await showCard();
    await press(button('Renommer Kubernetes'));
    focused();

    await press(button('Annuler'));
    await settle();

    expect(focused()).toEqual([expect.stringMatching(/^Catégorie proposée : Kubernetes/)]);
  });

  test('VoiceOver goes to the next card alone when a card is passed while it is named', async () => {
    await showCard();
    await press(button('Renommer Kubernetes'));
    focused();

    await pressCard('Plus tard');
    await settle(1_000);

    expect(focused()).toEqual([expect.stringMatching(/^Analysé/)]);
  });

  test('VoiceOver goes to a card named before when it comes in front again', async () => {
    await showTwo();
    await pressCard('Plus tard');
    await settle(1_000);
    await press(button('Renommer Guide vidéo'));
    await press(button('Annuler'));
    await press(screen.getByRole('button', { name: 'Précédente' }));
    await settle(1_000);
    focused();

    await pressCard('Plus tard');
    await settle(1_000);

    expect(focused()).toEqual([expect.stringMatching(/^Type proposé : Guide vidéo/)]);
  });

  test('a card passed while its name is changed comes back with its name', async () => {
    await showCard();
    await press(button('Renommer Kubernetes'));
    await type('Autre');

    await pressCard('Plus tard');
    await settle(1_000);
    await press(screen.getByRole('button', { name: 'Précédente' }));
    await settle(1_000);

    expect(inReview().queryByTestId('proposal-name')).toBeNull();
    expect(three()).toBe(true);
  });
});
