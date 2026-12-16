import { aCategory, aContentType, aTag } from '@/features/offline/__fixtures__/builders';
import { pathOf, type CategoryNode, type CategoryRowOfTree } from '@/features/offline/categoryTree';

import {
  categoryMergeTargets,
  searchTags,
  tagMergeTargets,
  typeMergeTargets,
} from './mergeTargets';

type Category = ReturnType<typeof aCategory>;

const node = (category: Category, subcategories: CategoryNode[] = []): CategoryNode => ({
  ...category,
  subcategories,
});

const dev = aCategory(1, 'Dev');
const java = aCategory(4, 'Java & Spring', { parent_id: 1 });
const infra = aCategory(3, 'Infra & DevOps');
const kubernetes = aCategory(7, 'Kubernetes', { parent_id: 3, status: 'proposed' });
const spring = aCategory(8, 'Spring');
const tree = [node(dev, [node(java)]), node(infra, [node(kubernetes)]), node(spring)];

const names = (targets: CategoryRowOfTree[]) =>
  targets.map(({ category, parents }) => pathOf(category, parents));

describe('categoryMergeTargets', () => {
  test.each<[string, Category, string[]]>([
    [
      'a root with subcategories: every other category, never itself nor those below it',
      infra,
      ['Dev', 'Dev › Java & Spring', 'Spring'],
    ],
    [
      'a root without subcategory: every other category, subcategories included',
      spring,
      ['Dev', 'Dev › Java & Spring', 'Infra & DevOps', 'Infra & DevOps › Kubernetes'],
    ],
    [
      'a subcategory: every other category, its own root and proposals included',
      java,
      ['Dev', 'Infra & DevOps', 'Infra & DevOps › Kubernetes', 'Spring'],
    ],
    [
      'a proposed subcategory',
      kubernetes,
      ['Dev', 'Dev › Java & Spring', 'Infra & DevOps', 'Spring'],
    ],
  ])('%s', (_name, source, expected) => {
    expect(names(categoryMergeTargets(source, tree))).toEqual(expected);
  });

  test('a subcategory of the third level: those above it, not those below it', () => {
    const boot = aCategory(5, 'Spring Boot', { parent_id: 4 });
    const starters = aCategory(6, 'Starters', { parent_id: 5 });
    const deep = [node(dev, [node(java, [node(boot, [node(starters)])])])];

    expect(names(categoryMergeTargets(boot, deep))).toEqual(['Dev', 'Dev › Java & Spring']);
  });

  test('a lone category has no target', () => {
    expect(categoryMergeTargets(spring, [node(spring)])).toEqual([]);
  });

  test('a root with subcategories can go into a subcategory listed among the roots', () => {
    const lille = aCategory(5, 'Lille', { parent_id: 40 });
    expect(
      names(categoryMergeTargets(dev, [node(dev, [node(java)]), node(lille), node(spring)])),
    ).toEqual(['Lille', 'Spring']);
  });

  test('a subcategory listed among the roots can take any other category', () => {
    const lille = aCategory(5, 'Lille', { parent_id: 40 });
    expect(names(categoryMergeTargets(lille, [node(dev, [node(java)]), node(lille)]))).toEqual([
      'Dev',
      'Dev › Java & Spring',
    ]);
  });
});

describe('typeMergeTargets', () => {
  test('every other type, active or proposed', () => {
    const guide = aContentType('video_guide', 'Guide vidéo', { status: 'proposed' });
    const other = aContentType('howto', 'Pas à pas', { status: 'proposed' });
    const tuto = aContentType('tutorial', 'Tuto');
    expect(typeMergeTargets(guide, [guide, other, tuto]).map((t) => t.key)).toEqual([
      'howto',
      'tutorial',
    ]);
  });
});

describe('tagMergeTargets', () => {
  test('every other tag, those carried by no item included', () => {
    const k8s = aTag(5, 'k8s', 6);
    expect(
      tagMergeTargets(k8s, [aTag(2, 'helm', 1), k8s, aTag(9, 'vinaigre', 0)]).map((t) => t.name),
    ).toEqual(['helm', 'vinaigre']);
  });
});

describe('searchTags', () => {
  const tags = [
    aTag(1, 'kubernetes'),
    aTag(2, 'spring-boot'),
    aTag(3, 'cafe'),
    aTag(4, 'helm'),
    aTag(5, 'boot-camp'),
  ];

  test.each([
    ['', ['kubernetes', 'spring-boot', 'cafe', 'helm', 'boot-camp']],
    ['   ', ['kubernetes', 'spring-boot', 'cafe', 'helm', 'boot-camp']],
    ['kube', ['kubernetes']],
    ['KUBE', ['kubernetes']],
    ['café', ['cafe']],
    ['boot', ['spring-boot', 'boot-camp']],
    ['ernetes', []],
    ['spring boot', ['spring-boot']],
    ['spring-b', ['spring-boot']],
    ['nothing', []],
  ])('« %s »', (query, expected) => {
    expect(searchTags(tags, query).map((tag) => tag.name)).toEqual(expected);
  });
});
