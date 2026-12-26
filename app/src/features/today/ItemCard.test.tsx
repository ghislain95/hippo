import { cleanup, screen } from 'expo-router/testing-library';

import {
  drawEntries,
  entryOf as cardOf,
  setFontScale,
  showEntries,
} from '@/features/library/__fixtures__/entries';
import {
  aCategory,
  aContentType,
  anItem,
  type Category,
  type ContentType,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { syncLast, tearDown } from '@/features/offline/__fixtures__/harness';
import type { LibraryEntry } from '@/features/offline/queries';
import { DEFAULT_GESTURES } from '@/features/offline/useGestures';
import { categoryIconIn, styleOf, within } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { ItemCard } from './ItemCard';

afterEach(async () => {
  await setFontScale();
  jest.restoreAllMocks();
  await tearDown();
});

const DEV = aCategory(1, 'Dev');
const JAVA = aCategory(2, 'Java & Spring', { parent_id: 1 });
const ARTICLE = aContentType('tech_article', 'Article technique');

const card = (entry: LibraryEntry) => (
  <ItemCard entry={entry} gestures={DEFAULT_GESTURES.item} reducedMotion={false} />
);

const showCards = (items: Item[], categories: Category[] = [], contentTypes: ContentType[] = []) =>
  showEntries({ items, categories, contentTypes }, card);

const BADGES = ['En attente', 'Échec', 'À trier', 'Dev', 'Cuisine'];

/** The badges and path a card shows, in order. */
function badgesOf(title: string): string[] {
  const shown = within(cardOf(title));
  return BADGES.filter((badge) => shown.queryByText(badge) !== null);
}

describe('A card tells what the item is', () => {
  test('A card shows its category, type and time', async () => {
    await showCards(
      [
        anItem({
          title: 'Spring Boot 4',
          site_name: 'spring.io',
          category_id: 2,
          content_type: 'tech_article',
          reading_minutes: 8,
        }),
      ],
      [DEV, JAVA],
      [ARTICLE],
    );

    const shown = within(cardOf('Spring Boot 4'));
    expect(shown.getByText('Dev › Java & Spring')).toBeVisible();
    expect(shown.getByText('spring.io · Article technique · 8 min')).toBeVisible();
  });

  test('A card shows the whole path of a category at any level', async () => {
    await showCards(
      [anItem({ title: 'Spring Boot 4', category_id: 3 })],
      [
        aCategory(9, 'Tech'),
        aCategory(1, 'Dev', { parent_id: 9 }),
        JAVA,
        aCategory(3, 'Spring Boot', { parent_id: 2 }),
      ],
    );

    const path = 'Tech › Dev › Java & Spring › Spring Boot';
    const text = within(cardOf('Spring Boot 4')).getByText(path);
    expect(text).toBeVisible();
    // Never cut: it wraps.
    expect(text.props.numberOfLines).toBeUndefined();
    expect(cardOf('Spring Boot 4').props.accessibilityLabel).toContain(path);
  });

  test('A card without site, type nor time has no orphan separator', async () => {
    await showCards([
      anItem({
        title: 'Plan du métro',
        kind: 'image',
        url: null,
        site_name: null,
        content_type: 'resource',
        reading_minutes: null,
      }),
    ]);

    expect(within(cardOf('Plan du métro')).getByText('Image')).toBeVisible();
  });

  test('a note of the type Note says it once', async () => {
    await showCards(
      [
        anItem({
          title: 'Idée',
          kind: 'note',
          url: null,
          site_name: null,
          content_type: 'note',
          reading_minutes: null,
        }),
      ],
      [],
      [aContentType('note', 'Note')],
    );

    expect(within(cardOf('Idée')).getByText('Note')).toBeVisible();
  });

  test('A card shows pin, lock, read and progress', async () => {
    await showCards([
      anItem({ title: 'Épingle', is_pinned: true }),
      anItem({ title: 'Réservée', is_private: true }),
      anItem({ title: 'Terminée', read_status: 'read' }),
      anItem({
        title: 'Commencée',
        read_status: 'in_progress',
        read_progress: 0.45,
        site_name: null,
        reading_minutes: null,
      }),
      anItem({ title: 'Ouverte', read_status: 'in_progress', read_progress: 0 }),
    ]);

    expect(within(cardOf('Épingle')).getByLabelText('Épinglé')).toBeVisible();
    expect(within(cardOf('Réservée')).getByLabelText('Privé')).toBeVisible();
    expect(within(cardOf('Terminée')).getByText('Lu')).toBeVisible();
    expect(within(cardOf('Commencée')).getByText(/ 45 %$/)).toBeVisible();
    expect(within(cardOf('Commencée')).getByText('Lu')).toBeVisible();
    expect(within(cardOf('Commencée')).getByTestId('progress-bar')).toBeVisible();
    // Opened, left at its very top: read, without a place.
    expect(within(cardOf('Ouverte')).getByText('Lu')).toBeVisible();
    expect(within(cardOf('Ouverte')).queryByText(/%/)).toBeNull();
    expect(within(cardOf('Ouverte')).queryByTestId('progress-bar')).toBeNull();
    const titleColour = (title: string) => styleOf(within(cardOf(title)).getByText(title)).color;
    for (const read of ['Commencée', 'Terminée', 'Ouverte']) {
      expect(titleColour(read)).toBe(tokens.colors.light.textMuted);
    }
    expect(within(cardOf('Terminée')).queryByLabelText(/Épinglé|Privé/)).toBeNull();
    expect(within(cardOf('Épingle')).queryByText(/Lu|%/)).toBeNull();
  });

  test('An invalid category colour falls back to the theme', async () => {
    await showCards(
      [anItem({ title: 'Invalide', category_id: 1 }), anItem({ title: 'Valide', category_id: 3 })],
      [{ ...DEV, display_color: 'rouge' }, aCategory(3, 'Cuisine', { display_color: '#2F7D4A' })],
    );

    expect(categoryIconIn(cardOf('Invalide'))?.colour).toBe(tokens.colors.light.accent);
    expect(categoryIconIn(cardOf('Valide'))?.colour).toBe('#2F7D4A');
  });
});

describe('A card tells where the item stands', () => {
  test('Each state has its badge', async () => {
    const pending = { status: 'queued', content_ok: null } as const;
    await showCards(
      [
        anItem({ title: 'Lien en file', ...pending }),
        anItem({
          title: 'Note privée',
          kind: 'note',
          url: null,
          status: 'extracted',
          is_private: true,
          content_ok: null,
        }),
        anItem({ title: 'Lien en échec', status: 'failed', content_ok: null }),
        anItem({ title: 'Lien analysé' }),
        anItem({ title: 'Rangé', category_id: 1 }),
        anItem({ title: 'Repris', category_id: 1, status: 'queued' }),
        anItem({ title: 'Retombé', category_id: 1, status: 'failed' }),
      ],
      [DEV],
    );

    expect(badgesOf('Lien en file')).toEqual(['En attente']);
    expect(badgesOf('Note privée')).toEqual(['À trier']);
    expect(badgesOf('Lien en échec')).toEqual(['Échec', 'À trier']);
    expect(badgesOf('Lien analysé')).toEqual(['À trier']);
    expect(badgesOf('Rangé')).toEqual(['Dev']);
    expect(badgesOf('Repris')).toEqual(['En attente', 'Dev']);
    expect(badgesOf('Retombé')).toEqual(['Échec', 'Dev']);
  });

  test('every status of the queue is pending, and none is for a private item', async () => {
    const statuses = ['queued', 'extracted', 'submitted'] as const;
    await showCards(
      statuses.flatMap((status) => [
        anItem({ title: `Public ${status}`, status }),
        anItem({ title: `Privé ${status}`, status, is_private: true }),
      ]),
    );

    for (const status of statuses) {
      expect(badgesOf(`Public ${status}`)).toEqual(['En attente']);
      expect(badgesOf(`Privé ${status}`)).toEqual(['À trier']);
    }
  });

  test('The card of a link-only item is À trier until it is filed', async () => {
    const linkOnly = { status: 'extracted', content_ok: null, link_only: true } as const;
    await showCards(
      [
        anItem({ title: 'Les dockers', ...linkOnly }),
        anItem({ title: 'Le marais', category_id: 1, ...linkOnly }),
      ],
      [DEV],
    );

    expect(badgesOf('Les dockers')).toEqual(['À trier']);
    expect(badgesOf('Le marais')).toEqual(['Dev']);
  });

  test('An item whose category was removed is not À trier', async () => {
    const h = await showCards([anItem({ title: 'Orphelin', category_id: 1 })], [DEV]);
    expect(badgesOf('Orphelin')).toEqual(['Dev']);

    await cleanup();
    jest.useRealTimers();
    await syncLast(h, { deletedCategories: [1] }, 'T2');
    await drawEntries(h, card);

    expect(badgesOf('Orphelin')).toEqual([]);
    expect(categoryIconIn(cardOf('Orphelin'))).toBeNull();
  });
});

describe('A card is one accessible button', () => {
  test('A card is read as one button', async () => {
    const title = 'Un titre assez long pour tenir sur plus de trois lignes, '.repeat(6).trim();
    await showCards(
      [
        anItem({
          title,
          status: 'queued',
          is_private: true,
          is_pinned: true,
          category_id: 2,
          content_type: 'tech_article',
          read_status: 'in_progress',
          read_progress: 0.45,
        }),
      ],
      [DEV, JAVA],
      [ARTICLE],
    );

    const cards = screen.getAllByRole('button', { name: /^Un titre/ });
    expect(cards).toHaveLength(1);
    const label = cardOf('Un titre').props.accessibilityLabel;
    for (const part of [
      title,
      'Dev › Java & Spring',
      'Article technique',
      'épinglé',
      'privé',
      'lu, laissé à 45 %',
    ]) {
      expect(label).toContain(part);
    }
    expect(label).not.toContain('en attente');
    expect(within(cardOf('Un titre')).queryAllByRole('button')).toHaveLength(0);
  });

  test('the label tells the states a card shows', async () => {
    await showCards([
      anItem({ title: 'Lien en file', status: 'queued' }),
      anItem({ title: 'Lien en échec', status: 'failed' }),
      anItem({ title: 'Lien lu', read_status: 'read' }),
    ]);

    expect(cardOf('Lien en file').props.accessibilityLabel).toMatch(/, en attente$/);
    expect(cardOf('Lien en échec').props.accessibilityLabel).toMatch(/, À trier, .*, échec$/);
    expect(cardOf('Lien lu').props.accessibilityLabel).toMatch(/, lu$/);
  });

  test('the label tells the kind, once', async () => {
    await showCards([
      anItem({ title: 'Plan', kind: 'image', site_name: 'lille.fr', reading_minutes: null }),
      anItem({ title: 'Idée', kind: 'note', site_name: null, reading_minutes: 2 }),
    ]);

    expect(cardOf('Plan').props.accessibilityLabel).toBe('Plan, À trier, Image, lille.fr');
    expect(cardOf('Idée').props.accessibilityLabel).toBe('Idée, À trier, Note, 2 min');
  });

  test('a number and its unit are never on two lines', async () => {
    await showCards([
      anItem({ title: 'Commencée', read_status: 'in_progress', read_progress: 0.45 }),
    ]);

    const meta = within(cardOf('Commencée')).getByText('example.com · 4 min · 45 %');
    expect(meta.props.children).toBe('example.com · 4\u00a0min · 45\u00a0%');
  });

  test('A title is never cut at accessibility sizes', async () => {
    const lines = () => screen.getByText('Tarte tatin').props.numberOfLines;

    await showCards([anItem({ title: 'Tarte tatin' })]);
    // The largest standard size of iOS, then its first accessibility size.
    for (const [scale, expected] of [
      [1, 3],
      [1.353, 3],
      [1.786, undefined],
      [3.571, undefined],
    ] as const) {
      await setFontScale(scale);
      expect(lines()).toBe(expected);
    }
  });
});
