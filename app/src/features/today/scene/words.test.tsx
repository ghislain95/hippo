// What the scene of Aujourd'hui says, on the app's real routes (today-scene design D6): the date and
// one thing to do at most, from the copy only.
import { act } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import {
  aCategory,
  aContentType,
  anItem,
  type Item,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { analysed, at, drawnBefore, MONDAY, TITLE } from '@/features/review/__fixtures__/review';
import {
  headerTitles,
  inTab,
  press,
  renderApp,
  shownTab,
  textOf,
  within,
} from '@/testing/renderApp';

const window = Dimensions.get('window');
const setFontScale = (fontScale: number) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

afterEach(async () => {
  await setFontScale(window.fontScale);
  jest.restoreAllMocks();
  await tearDown();
});

const today = () => inTab('today');
const scene = () => within(today().getByTestId('today-scene'));
const reviewButton = () => scene().queryByRole('button', { name: /^Faire la revue, / });
const resumeButton = () => scene().queryByRole('button', { name: /^Reprendre, / });

const showToday = (content: PageContent, now = MONDAY) => renderApp({ content, now });

const springBoot = (overrides: Partial<Item> = {}) =>
  anItem({
    title: 'Spring Boot',
    analyzed_at: at('01:00'),
    read_status: 'in_progress',
    read_progress: 0.42,
    read_progress_at: '2026-12-06T20:00:00Z',
    ...overrides,
  });

/** Six items to review, a proposed category and a proposed type. */
const sixToReview = (): PageContent => ({
  items: Array.from({ length: 6 }, () => anItem({ analyzed_at: at('03:00') })),
  categories: [aCategory(7, 'Kubernetes', { status: 'proposed' })],
  contentTypes: [aContentType('video_guide', 'Guide vidéo', { status: 'proposed' })],
  lastReviewAt: at('02:00'),
});

describe('The scene says the date and one thing to do', () => {
  test('A review that waits comes first', async () => {
    const content = { items: [...analysed('03:00'), springBoot()], lastReviewAt: at('02:00') };
    for (const hour of ['09:00', '15:00']) {
      await showToday(content, `2026-12-07T${hour}:00+01:00`);

      expect(reviewButton()).toBeVisible();
      expect(resumeButton()).toBeNull();
      expect(scene().getAllByRole('button')).toHaveLength(1);
      expect(scene().getByText('Lundi 7 décembre')).toBeVisible();
      const card = today().getByRole('button', { name: /^Reprendre la lecture, Spring Boot, / });
      expect(card).toBeVisible();
      expect(drawnBefore(TITLE, 'Reprendre la lecture')).toBe(true);
    }
  });

  test('Without a review the reading is offered', async () => {
    const item = springBoot();
    const app = await showToday({
      items: [springBoot({ title: 'Lu avant', read_progress_at: '2026-12-01T20:00:00Z' }), item],
      lastReviewAt: at('02:00'),
    });

    const sentence = scene().getByRole('header');
    expect(sentence).toHaveTextContent('Tu en étais à 42 % de « Spring Boot ».');
    expect(scene().getByText('Lundi 7 décembre')).toBeVisible();
    expect(scene().queryByText(TITLE)).toBeNull();
    await press(resumeButton()!);

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(shownTab()).toBe('today');
  });

  test('An item just begun is said without a share', async () => {
    await showToday({ items: [springBoot({ read_progress: 0 })], lastReviewAt: at('02:00') });

    expect(scene().getByRole('header')).toHaveTextContent('Tu as commencé « Spring Boot ».');
    expect(resumeButton()).toHaveAccessibleName('Reprendre, Spring Boot, en cours');
  });

  test('A private item in progress has its lock', async () => {
    const locks = () =>
      within(today().getByTestId('scene-water'))
        .queryAllByTestId('scene-private', { includeHiddenElements: true })
        .map((lock) => lock.props.accessibilityElementsHidden);
    await showToday({ items: [springBoot()], lastReviewAt: at('02:00') });
    expect(locks()).toEqual([]);

    await showToday({ items: [springBoot({ is_private: true })], lastReviewAt: at('02:00') });

    // For the eye: the button says it, and VoiceOver has no stop more.
    expect(locks()).toEqual([true]);
    expect(resumeButton()).toHaveAccessibleName('Reprendre, Spring Boot, privé, en cours, 42 %');
    expect(scene().queryByRole('image')).toBeNull();
  });

  test('With nothing to do the date is the title', async () => {
    await renderApp({ content: { items: [anItem()] }, now: '2026-12-03T10:00:00+01:00' });

    expect(scene().getAllByText('Jeudi 3 décembre')).toHaveLength(1);
    expect(scene().getByRole('header')).toHaveTextContent('Jeudi 3 décembre');
    expect(scene().queryByRole('button')).toBeNull();
  });

  test('Before the first sync the scene says the date only', async () => {
    await renderApp({
      now: '2026-12-03T10:00:00+01:00',
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
    });

    expect(scene().getAllByText(/./).map(textOf)).toEqual(['Jeudi 3 décembre']);
    expect(scene().queryByRole('button')).toBeNull();
    expect(drawnBefore('Jeudi 3 décembre', 'Serveur injoignable')).toBe(true);
  });
});

test('a copy that can no longer be read leaves the date alone', async () => {
  let broken = false;
  const app = await renderApp({
    now: MONDAY,
    content: { items: analysed('03:00'), lastReviewAt: at('02:00') },
    // The reads of the screen fail; the engine's own does not.
    openDb: async (db) => ({
      ...db,
      all: (...query) =>
        broken ? Promise.reject(new Error('Injected failure')) : db.all(...query),
    }),
  });
  expect(reviewButton()).toBeVisible();

  broken = true;
  await app.syncs({ items: analysed('04:00') });

  expect(today().getByText('Copie locale indisponible')).toBeVisible();
  expect(scene().getAllByText(/./).map(textOf)).toEqual(['Lundi 7 décembre']);
});

describe('The scene tells what the AI filed since the last review', () => {
  test('The scene counts the items filed and the proposals', async () => {
    await showToday({
      ...sixToReview(),
      items: [
        ...Array.from({ length: 6 }, () => anItem({ analyzed_at: at('02:00') })),
        anItem({ analyzed_at: '2026-12-04T06:00:00Z' }),
      ],
      lastReviewAt: '2026-12-04T08:12:00+01:00',
    });

    for (const text of [TITLE, "J'ai rangé 6 éléments.", '1 catégorie et 1 type proposés']) {
      expect(scene().getByText(text)).toBeVisible();
    }
  });

  test('The counts agree in number', async () => {
    const jardin = aCategory(1, 'Jardin', { status: 'proposed' });
    const velo = aCategory(2, 'Vélo', { status: 'proposed' });
    const video = aContentType('video_guide', 'Guide vidéo', { status: 'proposed' });
    const podcast = aContentType('podcast', 'Podcast', { status: 'proposed' });
    const copies: [PageContent, string[]][] = [
      [{ items: analysed('03:00') }, ["J'ai rangé 1 élément."]],
      [
        { items: analysed('03:00', '04:00'), categories: [jardin, velo] },
        ["J'ai rangé 2 éléments.", '2 catégories proposées'],
      ],
      [
        { items: analysed('03:00'), contentTypes: [video] },
        ["J'ai rangé 1 élément.", '1 type proposé'],
      ],
      [
        {
          items: analysed('03:00', '04:00', '05:00'),
          categories: [jardin],
          contentTypes: [video, podcast],
        },
        ["J'ai rangé 3 éléments.", '1 catégorie et 2 types proposés'],
      ],
    ];
    for (const [content, said] of copies) {
      await showToday({ ...content, lastReviewAt: at('02:00') });

      expect(scene().getAllByText(/./).map(textOf)).toEqual([
        'Lundi 7 décembre',
        TITLE,
        ...said,
        'Faire la revue',
      ]);
    }
  });

  test('Before any review every analysed item counts', async () => {
    await showToday({
      items: [...analysed('01:00', '02:00'), anItem({ analyzed_at: null })],
      lastReviewAt: null,
    });

    expect(scene().getByText("J'ai rangé 2 éléments.")).toBeVisible();
  });

  test('Proposals alone say nothing', async () => {
    await showToday({
      items: analysed('01:00'),
      categories: [aCategory(1, 'Jardin', { status: 'proposed' })],
      lastReviewAt: at('02:00'),
    });

    expect(today().queryByText(TITLE)).toBeNull();
    expect(reviewButton()).toBeNull();
  });

  test('An item analysed at the very instant of the review date does not count', async () => {
    await showToday({
      items: [anItem({ analyzed_at: '2026-12-07T02:01:00.100Z' })],
      lastReviewAt: '2026-12-07T02:01:00.1Z',
    });

    expect(today().queryByText(TITLE)).toBeNull();
  });

  test('A private item that kept its result counts', async () => {
    await showToday({
      items: [anItem({ analyzed_at: at('03:00'), is_private: true })],
      lastReviewAt: at('02:00'),
    });

    expect(scene().getByText("J'ai rangé 1 élément.")).toBeVisible();
  });

  test('A copy that does not know the review date says nothing of a review', async () => {
    await showToday({ items: analysed('03:00'), withoutReviewDate: true });

    expect(today().queryByText(TITLE)).toBeNull();
  });

  test('The review that waits is said offline', async () => {
    await renderApp({
      content: { items: analysed('03:00'), lastReviewAt: at('02:00') },
      now: MONDAY,
      server: (server) => server.answer(answers.noAnswer()),
    });

    expect(scene().getByText(TITLE)).toBeVisible();
    expect(today().getByText(/^Hors ligne/)).toBeVisible();
  });

  test('A sync that brings only a later review date takes the review away', async () => {
    const app = await showToday({ items: analysed('02:00', '02:01'), lastReviewAt: at('01:00') });
    expect(scene().getByText("J'ai rangé 2 éléments.")).toBeVisible();

    await app.syncs({ lastReviewAt: at('02:01') });

    expect(today().queryByText(TITLE)).toBeNull();
  });

  test('A sync that brings an earlier review date says the review again', async () => {
    const app = await showToday({ items: analysed('02:00'), lastReviewAt: at('02:01') });
    expect(today().queryByText(TITLE)).toBeNull();

    await app.syncs({ lastReviewAt: at('01:00') });

    expect(scene().getByText("J'ai rangé 1 élément.")).toBeVisible();
  });
});

describe('Nothing to read is said without filling', () => {
  test('Nothing to read under the review block', async () => {
    await showToday({
      items: [anItem({ analyzed_at: at('03:00'), read_status: 'read' })],
      lastReviewAt: at('02:00'),
    });

    expect(today().getByText('Rien à lire')).toBeVisible();
    expect(drawnBefore(TITLE, 'Rien à lire')).toBe(true);
  });
});

describe('« Faire la revue » opens the review', () => {
  test('The button of the scene opens the review', async () => {
    const app = await showToday(sixToReview());

    await press(
      scene().getByRole('button', {
        name: 'Faire la revue, 6 éléments rangés, 1 catégorie et 1 type proposés',
      }),
    );

    expect(app.pathname()).toBe('/review');
    expect(shownTab()).toBe('today');
    expect(headerTitles()).toContain(TITLE);
  });
});

describe('What the scene says is never cut', () => {
  test('The counts are whole at any text size', async () => {
    for (const scale of [1, 3.571]) {
      await setFontScale(scale);
      await showToday(sixToReview());

      const texts = scene().getAllByText(/./);
      expect(texts.map(textOf)).toEqual([
        'Lundi 7 décembre',
        TITLE,
        "J'ai rangé 6 éléments.",
        '1 catégorie et 1 type proposés',
        'Faire la revue',
      ]);
      for (const text of texts) {
        expect(text.props.numberOfLines).toBeUndefined();
      }
    }
  });

  test('A long title to resume is whole at an accessibility size', async () => {
    const title = 'Tout savoir des hippocampes '.repeat(12).slice(0, 300);
    const content = { items: [springBoot({ title })], lastReviewAt: at('02:00') };
    for (const [scale, lines] of [
      [1, 4],
      [1.353, 4],
      [1.786, undefined],
    ] as const) {
      await setFontScale(scale);
      await showToday(content);

      const sentence = scene().getByRole('header');
      expect(sentence.props.numberOfLines).toBe(lines);
      expect(sentence.props.accessibilityLabel).toBe(`Tu en étais à 42 % de « ${title} ».`);
      expect(resumeButton()?.props.accessibilityLabel).toContain(title);
    }
  });
});
