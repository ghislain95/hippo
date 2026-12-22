import { aCategory, aContentType, aTag } from '@/features/offline/__fixtures__/builders';
import type { CategoryNode } from '@/features/offline/categoryTree';

import { categoryActions, tagActions, typeActions } from './menus';

type Category = ReturnType<typeof aCategory>;

function node(category: Category, subcategories: CategoryNode[] = []): CategoryNode {
  return { ...category, subcategories };
}

const titles = (entries: { title: string }[]) => entries.map((entry) => entry.title);

describe('categoryActions', () => {
  const infra = aCategory(3, 'Infra & DevOps', { item_count: 3 });
  const kubernetes = aCategory(7, 'Kubernetes', {
    parent_id: 3,
    status: 'proposed',
    item_count: 3,
  });
  const menage = aCategory(9, 'Ménage');
  const dev = aCategory(1, 'Dev');
  const java = aCategory(4, 'Java & Spring', { parent_id: 1 });
  const lille = aCategory(5, 'Lille', { parent_id: 40 });

  test.each([
    [
      'a proposed subcategory with items',
      kubernetes,
      [node(infra, [node(kubernetes)])],
      ['Accepter', 'Modifier…', 'Déplacer vers…', 'Nouvelle sous-catégorie', 'Fusionner dans…'],
    ],
    [
      'an empty active root beside another',
      menage,
      [node(aCategory(2, 'Cuisine')), node(menage)],
      ['Modifier…', 'Déplacer vers…', 'Nouvelle sous-catégorie', 'Fusionner dans…', 'Supprimer'],
    ],
    [
      'an empty root with an empty subcategory',
      dev,
      [node(dev, [node(java)])],
      ['Modifier…', 'Nouvelle sous-catégorie'],
    ],
    [
      'an empty subcategory',
      java,
      [node(dev, [node(java)])],
      ['Modifier…', 'Déplacer vers…', 'Nouvelle sous-catégorie', 'Fusionner dans…', 'Supprimer'],
    ],
    [
      'an empty subcategory with an empty subcategory',
      java,
      [node(dev, [node(java, [node(aCategory(6, 'Spring Boot', { parent_id: 4 }))])])],
      ['Modifier…', 'Déplacer vers…', 'Nouvelle sous-catégorie', 'Fusionner dans…'],
    ],
    ['a lone root', menage, [node(menage)], ['Modifier…', 'Nouvelle sous-catégorie', 'Supprimer']],
    [
      'a root with items',
      aCategory(2, 'Cuisine', { item_count: 1 }),
      [node(aCategory(2, 'Cuisine', { item_count: 1 })), node(menage)],
      ['Modifier…', 'Déplacer vers…', 'Nouvelle sous-catégorie', 'Fusionner dans…'],
    ],
    [
      'an orphan subcategory among the roots',
      lille,
      [node(lille), node(menage)],
      ['Modifier…', 'Déplacer vers…', 'Nouvelle sous-catégorie', 'Fusionner dans…', 'Supprimer'],
    ],
    [
      'a proposed empty root',
      aCategory(6, 'Jardin', { status: 'proposed' }),
      [node(aCategory(6, 'Jardin', { status: 'proposed' }))],
      ['Accepter', 'Modifier…', 'Nouvelle sous-catégorie', 'Supprimer'],
    ],
  ])('%s', (_name, category, tree, expected) => {
    expect(titles(categoryActions(category, tree))).toEqual(expected);
  });

  test('every gesture has its key, its icon, and only Supprimer is destructive', () => {
    const entries = categoryActions(aCategory(6, 'Jardin', { status: 'proposed' }), [
      node(aCategory(6, 'Jardin', { status: 'proposed' })),
      node(menage),
    ]);

    expect(entries.map(({ key, icon, destructive }) => [key, icon, destructive])).toEqual([
      ['accept', 'checkmark', false],
      ['edit', 'pencil', false],
      ['move', 'folder', false],
      ['newSubcategory', 'plus', false],
      ['merge', 'arrow.triangle.merge', false],
      ['delete', 'trash', true],
    ]);
  });

  test('every gesture is disabled while a write waits', () => {
    const tree = [node(menage), node(aCategory(2, 'Cuisine'))];

    expect(categoryActions(menage, tree).map((entry) => entry.disabled)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(categoryActions(menage, tree, true).map((entry) => entry.disabled)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
  });
});

describe('typeActions', () => {
  const tuto = aContentType('tutorial', 'Tuto');
  const guide = aContentType('video_guide', 'Guide vidéo', {
    status: 'proposed',
    has_template: false,
    item_count: 1,
  });
  const podcast = aContentType('podcast', 'Podcast', { has_template: false });
  const heard = { ...podcast, item_count: 2 };

  test.each([
    [
      'a type with its own template, without item',
      tuto,
      [tuto, aContentType('recipe', 'Recette')],
      ['Modifier…'],
    ],
    ['a proposed type', guide, [guide, tuto], ['Accepter', 'Modifier…', 'Fusionner dans…']],
    [
      'an empty proposed type',
      { ...guide, item_count: 0 },
      [guide, tuto],
      ['Accepter', 'Modifier…', 'Fusionner dans…', 'Supprimer'],
    ],
    ['a lone proposed type', guide, [guide], ['Accepter', 'Modifier…']],
    ['a created type with items', heard, [heard, tuto], ['Modifier…', 'Fusionner dans…']],
    [
      'an empty created type',
      podcast,
      [podcast, tuto],
      ['Modifier…', 'Fusionner dans…', 'Supprimer'],
    ],
    ['a lone empty created type', podcast, [podcast], ['Modifier…', 'Supprimer']],
  ])('%s', (_name, type, types, expected) => {
    expect(titles(typeActions(type, types))).toEqual(expected);
  });

  test('every gesture is disabled while a write waits', () => {
    expect(typeActions(guide, [guide, tuto], true).every((entry) => entry.disabled)).toBe(true);
  });
});

describe('tagActions', () => {
  const k8s = aTag(5, 'k8s', 6);

  test.each([
    ['a tag beside another', [k8s, aTag(3, 'kubernetes', 1)], ['Renommer…', 'Fusionner dans…']],
    [
      'a tag beside one carried by no item',
      [k8s, aTag(2, 'vinaigre')],
      ['Renommer…', 'Fusionner dans…'],
    ],
    ['a lone tag', [k8s], ['Renommer…']],
  ])('%s', (_name, tags, expected) => {
    expect(titles(tagActions(k8s, tags))).toEqual(expected);
  });

  test('every gesture is disabled while a write waits', () => {
    expect(tagActions(k8s, [k8s], true).every((entry) => entry.disabled)).toBe(true);
  });
});
