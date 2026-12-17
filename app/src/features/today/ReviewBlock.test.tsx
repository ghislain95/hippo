import { act } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';

import {
  aCategory,
  aContentType,
  anItem,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  headerTitles,
  inTab,
  press,
  renderApp,
  shownTab,
  styleOf,
  within,
} from '@/testing/renderApp';
import { analysed, at, drawnBefore, MONDAY, TITLE } from '@/features/review/__fixtures__/review';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const today = () => inTab('today');
const NOW = MONDAY;

async function showToday(content: PageContent) {
  return renderApp({ content, now: NOW });
}

describe('« Revue de la nuit » shows what the AI filed since the last review', () => {
  test('The block counts the items filed and the proposals', async () => {
    const review = '2026-12-04T08:12:00+01:00';
    await showToday({
      items: [
        ...Array.from({ length: 6 }, () => anItem({ analyzed_at: at('02:00') })),
        anItem({ analyzed_at: '2026-12-04T06:00:00Z' }),
        anItem({
          title: 'Helm',
          read_status: 'in_progress',
          read_progress: 0.45,
          read_progress_at: '2026-12-06T20:00:00Z',
        }),
      ],
      categories: [aCategory(1, 'Infra'), aCategory(7, 'Kubernetes', { status: 'proposed' })],
      contentTypes: [aContentType('video_guide', 'Guide vidéo', { status: 'proposed' })],
      lastReviewAt: review,
    });

    expect(today().getByText(TITLE)).toBeVisible();
    expect(today().getByText('6 éléments rangés · 1 catégorie et 1 type proposés')).toBeVisible();
    expect(drawnBefore(TITLE, 'Reprendre la lecture')).toBe(true);
  });

  test('The counts agree in number', async () => {
    const copies: [PageContent, string][] = [
      [{ items: analysed('03:00') }, '1 élément rangé'],
      [
        {
          items: analysed('03:00', '04:00'),
          categories: [
            aCategory(1, 'Jardin', { status: 'proposed' }),
            aCategory(2, 'Vélo', { status: 'proposed' }),
          ],
        },
        '2 éléments rangés · 2 catégories proposées',
      ],
      [
        {
          items: analysed('03:00'),
          contentTypes: [aContentType('video_guide', 'Guide vidéo', { status: 'proposed' })],
        },
        '1 élément rangé · 1 type proposé',
      ],
      [
        {
          items: analysed('03:00', '04:00', '05:00'),
          categories: [aCategory(1, 'Jardin', { status: 'proposed' })],
          contentTypes: [
            aContentType('video_guide', 'Guide vidéo', { status: 'proposed' }),
            aContentType('podcast', 'Podcast', { status: 'proposed' }),
          ],
        },
        '3 éléments rangés · 1 catégorie et 2 types proposés',
      ],
    ];
    for (const [content, line] of copies) {
      await showToday({ ...content, lastReviewAt: at('02:00') });
      expect(today().getByText(line)).toBeVisible();
    }
  });

  test('Before any review every analysed item counts', async () => {
    await showToday({
      items: [...analysed('01:00', '02:00'), anItem({ analyzed_at: null })],
      lastReviewAt: null,
    });

    expect(today().getByText('2 éléments rangés')).toBeVisible();
  });

  test('Proposals alone show no block', async () => {
    await showToday({
      items: analysed('01:00'),
      categories: [aCategory(1, 'Jardin', { status: 'proposed' })],
      lastReviewAt: at('02:00'),
    });

    expect(today().queryByText(TITLE)).toBeNull();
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

    expect(today().getByText('1 élément rangé')).toBeVisible();
  });

  test('A copy that does not know the review date shows no block', async () => {
    await showToday({ items: analysed('03:00'), withoutReviewDate: true });

    expect(today().queryByText(TITLE)).toBeNull();
  });

  test('The block is shown offline', async () => {
    await renderApp({
      content: { items: analysed('03:00'), lastReviewAt: at('02:00') },
      now: NOW,
      server: (server) => server.answer(answers.noAnswer()),
    });

    expect(today().getByText(TITLE)).toBeVisible();
    expect(today().getByText(/^Hors ligne/)).toBeVisible();
  });

  test('A sync that brings only a later review date removes the block', async () => {
    const app = await showToday({ items: analysed('02:00', '02:01'), lastReviewAt: at('01:00') });
    expect(today().getByText('2 éléments rangés')).toBeVisible();

    await app.syncs({ lastReviewAt: at('02:01') });

    expect(today().queryByText(TITLE)).toBeNull();
  });

  test('A sync that brings an earlier review date shows the block again', async () => {
    const app = await showToday({ items: analysed('02:00'), lastReviewAt: at('02:01') });
    expect(today().queryByText(TITLE)).toBeNull();

    await app.syncs({ lastReviewAt: at('01:00') });

    expect(today().getByText('1 élément rangé')).toBeVisible();
  });
});

describe('Nothing to read is said without filling', () => {
  test('Nothing to read under the review block', async () => {
    await showToday({
      items: [anItem({ analyzed_at: at('03:00'), read_status: 'read' })],
      lastReviewAt: at('02:00'),
    });

    expect(today().getByText(TITLE)).toBeVisible();
    expect(today().getByText('Rien à lire')).toBeVisible();
    expect(drawnBefore(TITLE, 'Rien à lire')).toBe(true);
  });
});

describe('The block opens the review', () => {
  test('The block is a button that opens the review', async () => {
    const app = await showToday({
      items: Array.from({ length: 6 }, () => anItem({ analyzed_at: at('03:00') })),
      categories: [aCategory(7, 'Kubernetes', { status: 'proposed' })],
      contentTypes: [aContentType('video_guide', 'Guide vidéo', { status: 'proposed' })],
      lastReviewAt: at('02:00'),
    });

    const block = today().getByRole('button', {
      name: 'Revue de la nuit, 6 éléments rangés, 1 catégorie et 1 type proposés',
    });
    await press(block);

    expect(app.pathname()).toBe('/review');
    expect(shownTab()).toBe('today');
    expect(headerTitles()).toContain(TITLE);
  });
});

describe('The review of the night holds on one line', () => {
  const window = Dimensions.get('window');
  const setFontScale = (fontScale: number) =>
    act(async () => Dimensions.set({ window: { ...window, fontScale } }));
  afterEach(() => setFontScale(window.fontScale));

  test.each([
    ['the standard text size', 1],
    ['an accessibility size', 2],
  ])('The review is one row with its whole text, at %s', async (_name, scale) => {
    await setFontScale(scale);
    await showToday({
      items: Array.from({ length: 6 }, () => anItem({ analyzed_at: at('03:00') })),
      categories: [aCategory(7, 'Kubernetes', { status: 'proposed' })],
      contentTypes: [aContentType('video_guide', 'Guide vidéo', { status: 'proposed' })],
      lastReviewAt: at('02:00'),
    });

    // The moon gives its width to the words, which would be cut without it.
    expect(today().queryAllByTestId('review-icon')).toHaveLength(scale === 1 ? 1 : 0);
    const row = today().getByTestId('review-texts');
    expect(styleOf(row)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    for (const text of [TITLE, '6 éléments rangés · 1 catégorie et 1 type proposés']) {
      const drawn = within(row).getByText(text);
      expect(drawn).toBeVisible();
      expect(drawn.props.numberOfLines).toBeUndefined();
    }
  });
});
