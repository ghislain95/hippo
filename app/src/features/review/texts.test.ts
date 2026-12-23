import { anItem } from '@/features/offline/__fixtures__/builders';
import type { ReviewEntry } from '@/features/offline/queries';
import { asSummary } from '@/testing/review';

import {
  blockLabel,
  blockLine,
  categoryLine,
  completionAlertOf,
  reasonText,
  reviewRowLabel,
  reviewSubtitle,
  typeLine,
} from './texts';

describe('the block line', () => {
  test.each([
    [{ items: 1, categories: 0, types: 0 }, '1 élément rangé'],
    [{ items: 6, categories: 0, types: 0 }, '6 éléments rangés'],
    [{ items: 2, categories: 2, types: 0 }, '2 éléments rangés · 2 catégories proposées'],
    [{ items: 1, categories: 1, types: 0 }, '1 élément rangé · 1 catégorie proposée'],
    [{ items: 1, categories: 0, types: 1 }, '1 élément rangé · 1 type proposé'],
    [{ items: 4, categories: 0, types: 2 }, '4 éléments rangés · 2 types proposés'],
    [{ items: 6, categories: 1, types: 1 }, '6 éléments rangés · 1 catégorie et 1 type proposés'],
    [{ items: 3, categories: 1, types: 2 }, '3 éléments rangés · 1 catégorie et 2 types proposés'],
    [{ items: 3, categories: 2, types: 1 }, '3 éléments rangés · 2 catégories et 1 type proposés'],
  ])('%o', (counts, line) => {
    expect(blockLine(counts)).toBe(line);
  });

  test('the label says the title and the parts, with commas', () => {
    expect(blockLabel({ items: 6, categories: 1, types: 1 })).toBe(
      'Revue de la nuit, 6 éléments rangés, 1 catégorie et 1 type proposés',
    );
    expect(blockLabel({ items: 1, categories: 0, types: 0 })).toBe(
      'Revue de la nuit, 1 élément rangé',
    );
  });
});

describe('the subtitle of the review', () => {
  const NOW = Date.parse('2026-12-07T09:41:00+01:00');

  test.each([
    [1, '2026-12-04T07:12:00Z', '1 élément rangé depuis ta revue de vendredi, 08:12'],
    [6, '2026-12-04T07:12:00Z', '6 éléments rangés depuis ta revue de vendredi, 08:12'],
    [3, null, 'Ta première revue : 3 éléments rangés'],
    [1, null, 'Ta première revue : 1 élément rangé'],
    [0, '2026-12-04T07:12:00Z', null],
    [0, null, null],
  ])('%i items, last review %s', (count, last, expected) => {
    expect(reviewSubtitle(count, last, NOW)).toBe(expected);
  });
});

describe('the line of a proposal', () => {
  test.each([
    [
      'a subcategory with its root',
      categoryLine(3, 'Infra & DevOps'),
      'Sous Infra & DevOps · 3 éléments',
    ],
    [
      'a category under a subcategory',
      categoryLine(3, 'Tech › Infra\n& DevOps'),
      'Sous Tech › Infra & DevOps · 3 éléments',
    ],
    ['a root', categoryLine(1, null), '1 élément'],
    ['a subcategory whose root the copy lacks', categoryLine(0, null), '0 élément'],
    ['a type', typeLine(4), '4 éléments · fiche générique'],
    ['a type of one item', typeLine(1), '1 élément · fiche générique'],
  ])('%s', (_name, line, expected) => {
    expect(line).toBe(expected);
  });

  test('a reason is quoted with non-breaking spaces, none without', () => {
    expect(reasonText('Vidéos pas à pas.')).toBe('« Vidéos pas à pas. »');
    expect(reasonText(null)).toBeNull();
    expect(reasonText('  ')).toBeNull();
  });
});

describe('the label of an item of the review', () => {
  const entry = (overrides: Partial<ReviewEntry> = {}): ReviewEntry => ({
    summary: asSummary(anItem({ title: 'Helm', site_name: 'helm.sh', content_type: 'tutorial' })),
    category: {
      id: 7,
      name: 'Kubernetes',
      color: '#3A5BC7',
      icon: 'folder',
      parents: [{ id: 3, name: 'Infra & DevOps' }],
    },
    otherCategories: [],
    contentTypeName: 'Tuto',
    tags: [
      { id: 1, name: 'helm' },
      { id: 2, name: 'kubernetes' },
    ],
    categoryProposed: false,
    typeProposed: false,
    ...overrides,
  });

  test('says the title, the path, the site, the type and the tags', () => {
    expect(reviewRowLabel(entry())).toBe(
      'Helm, Infra & DevOps › Kubernetes, helm.sh, Tuto, helm, kubernetes',
    );
  });

  test('says what is proposed', () => {
    expect(reviewRowLabel(entry({ categoryProposed: true, typeProposed: true }))).toBe(
      'Helm, Infra & DevOps › Kubernetes, proposée, helm.sh, Tuto, proposé, helm, kubernetes',
    );
  });

  test('says a private item and one without category', () => {
    const item = asSummary(
      anItem({ title: 'Note', is_private: true, site_name: null, kind: 'note' }),
    );
    expect(
      reviewRowLabel(entry({ summary: item, category: null, contentTypeName: null, tags: [] })),
    ).toBe('Note, À trier, Note, privé');
  });
});

describe('what a completion says', () => {
  test.each<[string, Parameters<typeof completionAlertOf>[0], object | null]>([
    ['done', { kind: 'done', data: undefined }, null],
    ['no answer, said by the retry dialog', { kind: 'noAnswer' }, null],
    [
      '401',
      { kind: 'tokenRefused' },
      {
        title: 'Accès refusé',
        message: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
      },
    ],
    [
      '400 with its detail',
      { kind: 'refused', status: 400, type: 'about:blank', detail: 'Corps invalide.' },
      { title: 'Hippo a refusé', message: 'Corps invalide.' },
    ],
    [
      '400 without detail',
      { kind: 'refused', status: 400, type: null, detail: null },
      { title: 'Hippo a refusé', message: 'Le serveur a refusé ce changement (HTTP 400).' },
    ],
    [
      '404, from a server without the route',
      { kind: 'gone' },
      { title: 'Hippo a refusé', message: 'Le serveur a refusé ce changement (HTTP 404).' },
    ],
  ])('%s', (_name, outcome, expected) => {
    expect(completionAlertOf(outcome)).toEqual(expected);
  });
});
