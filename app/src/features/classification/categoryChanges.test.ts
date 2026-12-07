import { aCategory } from '@/features/offline/__fixtures__/builders';
import type { CategoryNode } from '@/features/offline/queries';

import {
  changedMembers,
  creationBody,
  descriptionError,
  fieldsOf,
  nameError,
  newFields,
  placeChoices,
  type CategoryFields,
} from './categoryChanges';
import { PALETTE } from './palette';

const LS = String.fromCodePoint(0x2028);

const cuisine: CategoryFields = {
  name: 'Cuisine',
  description: 'Recettes',
  parentId: null,
  color: '#C2571A',
};

describe('fieldsOf', () => {
  test('the stored category, its name on one line and no description as blank', () => {
    expect(
      fieldsOf(aCategory(7, 'Infra\n\ncloud', { parent_id: 3, color: null, description: null })),
    ).toEqual({ name: 'Infra cloud', description: '', parentId: 3, color: null });
    expect(fieldsOf(aCategory(7, `Infra${LS}cloud\r\nnative`)).name).toBe('Infra cloud native');
  });

  test('a new category starts blank, under its parent with its colour', () => {
    expect(newFields(null)).toEqual({ name: '', description: '', parentId: null, color: null });
    expect(newFields(4)).toEqual({ name: '', description: '', parentId: 4, color: null });
  });
});

describe('changedMembers', () => {
  test.each<[string, Partial<CategoryFields>, object]>([
    ['nothing changed', {}, {}],
    ['the name alone, trimmed', { name: ' Cuisine du monde ' }, { name: 'Cuisine du monde' }],
    ['spaces around the name only', { name: '  Cuisine ' }, {}],
    [
      'the description alone',
      { description: 'Recettes et astuces' },
      { description: 'Recettes et astuces' },
    ],
    ['a cleared description is null', { description: '' }, { description: null }],
    ['a blank description is null', { description: '   ' }, { description: null }],
    ['the place alone', { parentId: 3 }, { parent_id: 3 }],
    ['the colour alone', { color: '#2F7D4A' }, { color: '#2F7D4A' }],
    ['the root colour again', { color: null }, { color: null }],
    [
      'every member',
      { name: 'Plats', description: '', parentId: 3, color: null },
      { name: 'Plats', description: null, parent_id: 3, color: null },
    ],
  ])('%s', (_name, change, expected) => {
    expect(changedMembers(cuisine, { ...cuisine, ...change })).toEqual(expected);
  });

  test('a name changed and changed back is not sent', () => {
    expect(changedMembers(cuisine, { ...cuisine, name: 'Cuisines' })).toEqual({ name: 'Cuisines' });
    expect(changedMembers(cuisine, { ...cuisine, name: 'Cuisine' })).toEqual({});
  });

  test('an initial null description and a blank field are equal', () => {
    const initial = { ...cuisine, description: '' };
    expect(changedMembers(initial, { ...initial, description: '  ' })).toEqual({});
  });

  test('a name with line breaks, untouched, is not sent', () => {
    const initial = fieldsOf(aCategory(7, 'Infra\ncloud'));
    expect(changedMembers(initial, { ...initial, color: '#2F7D4A' })).toEqual({ color: '#2F7D4A' });
  });
});

describe('creationBody', () => {
  test.each<[string, CategoryFields, object]>([
    [
      'a root with a swatch',
      { ...newFields(null), name: ' Jardin ', color: '#2F7D4A' },
      { name: 'Jardin', color: '#2F7D4A' },
    ],
    ['a root without a swatch', { ...newFields(null), name: 'Jardin' }, { name: 'Jardin' }],
    [
      'a subcategory with its root colour',
      { ...newFields(4), name: 'Lille' },
      { name: 'Lille', parent_id: 4 },
    ],
    [
      'a subcategory described, with a swatch',
      { name: 'Lille', description: ' Nord ', parentId: 4, color: '#B3366B' },
      { name: 'Lille', parent_id: 4, description: 'Nord', color: '#B3366B' },
    ],
    [
      'a blank description',
      { ...newFields(null), name: 'Jardin', description: '  ' },
      { name: 'Jardin' },
    ],
  ])('%s', (_name, fields, expected) => {
    expect(creationBody(fields)).toEqual(expected);
  });
});

describe('lengths, in code points', () => {
  test.each([
    ['', null],
    ['x'.repeat(50), null],
    [`  ${'x'.repeat(50)}  `, null],
    ['x'.repeat(51), '50 caractères au plus.'],
    // 50 emoji: 100 UTF-16 units, 50 characters.
    ['😀'.repeat(50), null],
    ['😀'.repeat(51), '50 caractères au plus.'],
  ])('name %#', (name, expected) => {
    expect(nameError(name)).toBe(expected);
  });

  test.each([
    ['', null],
    ['é'.repeat(200), null],
    ['é'.repeat(201), '200 caractères au plus.'],
    ['😀'.repeat(200), null],
  ])('description %#', (description, expected) => {
    expect(descriptionError(description)).toBe(expected);
  });
});

describe('placeChoices', () => {
  const node = (
    category: ReturnType<typeof aCategory>,
    subs: ReturnType<typeof aCategory>[] = [],
  ) => ({ ...category, subcategories: subs }) as CategoryNode;
  const tree = [
    node(aCategory(1, 'Dev'), [aCategory(4, 'Java & Spring', { parent_id: 1 })]),
    node(aCategory(3, 'Infra & DevOps', { status: 'proposed' })),
    node(aCategory(7, 'Kubernetes')),
    node(aCategory(5, 'Lille', { parent_id: 40 })),
  ];

  test('the roots, proposals included, without the category itself nor an orphan subcategory', () => {
    expect(placeChoices(7, tree).map((c) => c.name)).toEqual(['Dev', 'Infra & DevOps']);
  });

  test('every root for a new category', () => {
    expect(placeChoices(null, tree).map((c) => c.name)).toEqual([
      'Dev',
      'Infra & DevOps',
      'Kubernetes',
    ]);
  });
});

describe('PALETTE', () => {
  test('eight named colours, unique, as #RRGGBB', () => {
    expect(PALETTE).toHaveLength(8);
    expect(new Set(PALETTE.map((swatch) => swatch.hex)).size).toBe(8);
    expect(new Set(PALETTE.map((swatch) => swatch.name)).size).toBe(8);
    for (const swatch of PALETTE) {
      expect(swatch.hex).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
