import { cleanup, screen } from 'expo-router/testing-library';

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
import { allTexts, categoryIconIn, styleOf, textOf, within } from '@/testing/renderApp';
import { tint } from '@/ui/colour';
import tokens from '@/ui/theme/tokens.json';

import {
  drawEntries,
  entryOf,
  NO_GESTURES,
  setFontScale,
  showEntries,
} from './__fixtures__/entries';
import { ItemRow } from './ItemRow';

beforeEach(() => setFontScale(1));

afterEach(async () => {
  await setFontScale();
  await tearDown();
});

const { colors, sizes } = tokens;
const TECH = aCategory(9, 'Tech');
const DEV = aCategory(1, 'Dev');
const JAVA = aCategory(2, 'Java & Spring', { parent_id: 1, icon: 'book', display_icon: 'book' });
const ARTICLE = aContentType('tech_article', 'Article technique');

const row = (entry: LibraryEntry) => <ItemRow entry={entry} q="" gestures={NO_GESTURES} />;

const showRows = (
  items: Item[],
  categories: Category[] = [],
  contentTypes: ContentType[] = [],
  draw = row,
) => showEntries({ items, categories, contentTypes }, draw);

/** The texts a row draws, in order. */
const textsOf = (title: string) => allTexts(entryOf(title)).map(textOf);

/** The symbols a row draws, in order. */
const symbolsOf = (title: string) =>
  entryOf(title)
    .queryAll((node) => /SymbolModule/.test(node.type))
    .map((node) => node.props.name);

const BADGES = ['En attente', 'Échec', 'À trier'];
const badgesOf = (title: string) => textsOf(title).filter((text) => BADGES.includes(text));

describe('A row tells what the item is', () => {
  test('A row shows its category, its site and its time', async () => {
    await showRows(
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

    // Neither the path nor the type: the label has them.
    expect(textsOf('Spring Boot 4')).toEqual([
      'Spring Boot 4',
      'Java & Spring · spring.io · 8 min',
    ]);
    const colour = JAVA.display_color;
    expect(categoryIconIn(entryOf('Spring Boot 4'))).toEqual({
      symbol: 'book',
      colour,
      size: tokens.textSizes.body,
      // At any level: a row has one form.
      square: tint(colour, colors.light.surface),
    });
  });

  test('A row without category, site nor time has no orphan separator', async () => {
    await showRows([
      anItem({
        title: 'Plan du métro',
        kind: 'image',
        url: null,
        site_name: null,
        reading_minutes: null,
        status: 'queued',
      }),
    ]);

    expect(textsOf('Plan du métro')).toEqual(['Plan du métro', 'Image', 'En attente']);
    expect(symbolsOf('Plan du métro')[0]).toBe('photo');
    expect(categoryIconIn(entryOf('Plan du métro'))).toBeNull();
  });

  test('A row shows reading, pin and lock', async () => {
    await showRows([
      anItem({ title: 'Nouvelle' }),
      anItem({ title: 'Commencée', read_status: 'in_progress', read_progress: 0.45 }),
      anItem({ title: 'Terminée', read_status: 'read' }),
      anItem({ title: 'Épingle', is_pinned: true }),
      anItem({ title: 'Réservée', is_private: true }),
      anItem({ title: 'Ouverte', read_status: 'in_progress', read_progress: 0 }),
    ]);

    const marks = (title: string) =>
      ['À lire', 'Lu', 'Épinglé', 'Privé'].filter(
        (mark) => within(entryOf(title)).queryByLabelText(mark) !== null,
      );
    expect(marks('Nouvelle')).toEqual(['À lire']);
    expect(marks('Commencée')).toEqual(['Lu']);
    // The percentage, then the check.
    const progress = within(entryOf('Commencée')).getByText('45 %');
    expect(progress.parent?.children.indexOf(progress)).toBe(0);
    expect(within(progress.parent!).getByLabelText('Lu')).toBeTruthy();
    expect(marks('Terminée')).toEqual(['Lu']);
    // Opened, left at its very top: as one read to its end.
    expect(marks('Ouverte')).toEqual(['Lu']);
    expect(textsOf('Ouverte')).toEqual(['Ouverte', ...textsOf('Terminée').slice(1)]);
    expect(marks('Épingle')).toEqual(['À lire', 'Épinglé']);
    expect(marks('Réservée')).toEqual(['À lire', 'Privé']);

    const titleColour = (title: string) => styleOf(within(entryOf(title)).getByText(title)).color;
    for (const read of ['Commencée', 'Terminée', 'Ouverte']) {
      expect(titleColour(read)).toBe(colors.light.textMuted);
    }
    expect(titleColour('Nouvelle')).toBe(colors.light.text);
  });

  test('An invalid category colour falls back to the theme in a row', async () => {
    await showRows(
      [anItem({ title: 'Invalide', category_id: 1 }), anItem({ title: 'Valide', category_id: 3 })],
      [{ ...DEV, display_color: 'rouge' }, aCategory(3, 'Cuisine', { display_color: '#2F7D4A' })],
    );

    expect(categoryIconIn(entryOf('Invalide'))?.colour).toBe(colors.light.accent);
    expect(categoryIconIn(entryOf('Valide'))?.colour).toBe('#2F7D4A');
  });

  test('the searched words are marked in its title', async () => {
    await showRows([anItem({ title: 'Kubernetes en production' })], [], [], (entry) => (
      <ItemRow entry={entry} q="kube" gestures={NO_GESTURES} />
    ));

    expect(within(entryOf('Kubernetes')).getByText('Kube')).toBeVisible();
    expect(textsOf('Kubernetes')[0]).toBe('Kubernetes en production');
  });
});

describe('A row tells where the item stands', () => {
  test('Each state has its badge on a row', async () => {
    const pending = { status: 'queued', content_ok: null } as const;
    await showRows(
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
    expect(badgesOf('Rangé')).toEqual([]);
    expect(badgesOf('Repris')).toEqual(['En attente']);
    expect(badgesOf('Retombé')).toEqual(['Échec']);
  });

  test('A link-only item is À trier until it is filed', async () => {
    const linkOnly = { status: 'extracted', content_ok: null, link_only: true } as const;
    await showRows(
      [
        anItem({ title: 'Les dockers', ...linkOnly }),
        anItem({ title: 'Le marais', category_id: 1, ...linkOnly }),
      ],
      [DEV],
    );

    expect(badgesOf('Les dockers')).toEqual(['À trier']);
    expect(badgesOf('Le marais')).toEqual([]);
  });

  test('An item whose category was removed is not À trier on a row', async () => {
    const h = await showRows(
      [anItem({ title: 'Orphelin', category_id: 1, site_name: null, reading_minutes: null })],
      [DEV],
    );
    expect(textsOf('Orphelin')).toEqual(['Orphelin', 'Dev · Lien']);

    await cleanup();
    jest.useRealTimers();
    await syncLast(h, { deletedCategories: [1] }, 'T2');
    await drawEntries(h, row);

    expect(textsOf('Orphelin')).toEqual(['Orphelin', 'Lien']);
    expect(categoryIconIn(entryOf('Orphelin'))).toBeNull();
    expect(symbolsOf('Orphelin')[0]).toBe('link');
    expect(entryOf('Orphelin').props.accessibilityLabel).toBe('Orphelin, Lien, à lire');
  });
});

describe('A row is one accessible button', () => {
  test('A row is read as one button', async () => {
    const title = 'Un titre assez long pour tenir sur plus de deux lignes, '.repeat(6).trim();
    await showRows(
      [
        anItem({
          title,
          is_private: true,
          is_pinned: true,
          category_id: 1,
          content_type: 'tech_article',
          read_status: 'in_progress',
          read_progress: 0.45,
        }),
        anItem({
          title: 'Une idée',
          kind: 'note',
          url: null,
          site_name: null,
          status: 'queued',
          reading_minutes: null,
        }),
      ],
      [TECH, { ...DEV, parent_id: 9 }],
      [ARTICLE],
    );

    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(entryOf('Un titre').props.accessibilityLabel).toBe(
      [
        title,
        'Tech › Dev',
        'Lien',
        'example.com',
        'Article technique',
        '4 min',
        'épinglé',
        'privé',
        'lu, laissé à 45 %',
      ].join(', '),
    );
    expect(entryOf('Une idée').props.accessibilityLabel).toBe('Une idée, Note, en attente, à lire');
    expect(styleOf(entryOf('Un titre')).minHeight).toBeGreaterThanOrEqual(sizes.target);
  });

  test('its marks go under its text at the accessibility sizes', async () => {
    await showRows([anItem({ title: 'Tarte tatin', is_pinned: true, is_private: true })]);
    const underTheText = () =>
      ['À lire', 'Épinglé', 'Privé'].map(
        (mark) => within(screen.getByTestId('row-texts')).queryByLabelText(mark) !== null,
      );

    await setFontScale(1);
    expect(underTheText()).toEqual([false, false, false]);
    await setFontScale(3.571);
    expect(underTheText()).toEqual([true, true, true]);
    expect(within(entryOf('Tarte')).getAllByLabelText('Épinglé')).toHaveLength(1);
  });

  test('A row is never cut at accessibility sizes', async () => {
    await showRows([anItem({ title: 'Tarte tatin' })]);
    const lines = () =>
      [screen.getByText('Tarte tatin'), screen.getByText(/^example\.com/)].map(
        (text) => text.props.numberOfLines,
      );

    // The largest standard size of iOS, then its first accessibility size.
    for (const [scale, expected] of [
      [1, [2, 1]],
      [1.353, [2, 1]],
      [1.786, [undefined, undefined]],
      [3.571, [undefined, undefined]],
    ] as const) {
      await setFontScale(scale);
      expect(lines()).toEqual(expected);
    }
  });
});
