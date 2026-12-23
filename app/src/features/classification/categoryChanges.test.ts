import { aCategory } from '@/features/offline/__fixtures__/builders';
import type { CategoryNode } from '@/features/offline/categoryTree';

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

const LS = String.fromCodePoint(0x2028);

const cuisine: CategoryFields = {
  name: 'Cuisine',
  description: 'Recettes',
  parentId: null,
  color: '#C2571A',
  icon: 'cutlery',
};

describe('fieldsOf', () => {
  test('a stored colour is read in upper case, as the swatches send it', () => {
    expect(fieldsOf(aCategory(2, 'Cuisine', { color: '#bc5805' })).color).toBe('#BC5805');
    expect(fieldsOf(aCategory(2, 'Cuisine', { color: null })).color).toBeNull();
  });

  test('its own icon, never the one it shows from above', () => {
    expect(fieldsOf(aCategory(2, 'Cuisine', { icon: 'cup' })).icon).toBe('cup');
    expect(fieldsOf(aCategory(2, 'Cuisine', { display_icon: 'cup' })).icon).toBeNull();
  });

  test('the stored category, its name on one line and no description as blank', () => {
    expect(
      fieldsOf(aCategory(7, 'Infra\n\ncloud', { parent_id: 3, color: null, description: null })),
    ).toEqual({ name: 'Infra cloud', description: '', parentId: 3, color: null, icon: null });
    expect(fieldsOf(aCategory(7, `Infra${LS}cloud\r\nnative`)).name).toBe('Infra cloud native');
  });

  test('a new category starts blank, under its parent with its colour', () => {
    expect(newFields(null)).toEqual({
      name: '',
      description: '',
      parentId: null,
      color: null,
      icon: null,
    });
    expect(newFields(4)).toEqual({
      name: '',
      description: '',
      parentId: 4,
      color: null,
      icon: null,
    });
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
    ['the colour above again', { color: null }, { color: null }],
    ['the icon alone', { icon: 'carrot' }, { icon: 'carrot' }],
    ['the icon above again', { icon: null }, { icon: null }],
    [
      'every member',
      { name: 'Plats', description: '', parentId: 3, color: null, icon: 'cup' },
      { name: 'Plats', description: null, parent_id: 3, color: null, icon: 'cup' },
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

  test('a member sent without an answer is sent again, changed or not', () => {
    expect(
      changedMembers(cuisine, { ...cuisine, icon: 'cup' }, new Set(['color', 'parent_id'])),
    ).toEqual({ parent_id: null, color: '#C2571A', icon: 'cup' });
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
      'a root with an icon',
      { ...newFields(null), name: 'Jardin', icon: 'tree' },
      { name: 'Jardin', icon: 'tree' },
    ],
    [
      'a subcategory described, with a swatch',
      { ...newFields(4), name: 'Lille', description: ' Nord ', color: '#B3366B' },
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
    subcategories: CategoryNode[] = [],
  ): CategoryNode => ({ ...category, subcategories });
  const tree = [
    node(aCategory(1, 'Dev'), [node(aCategory(4, 'Java & Spring', { parent_id: 1 }))]),
    node(aCategory(3, 'Infra & DevOps', { status: 'proposed' })),
    node(aCategory(7, 'Kubernetes')),
    node(aCategory(5, 'Lille', { parent_id: 40 })),
  ];

  const names = (selfId: number | null) =>
    placeChoices(selfId, tree).map(({ category }) => category.name);

  test('every category at any level, proposals included, without itself nor those below it', () => {
    expect(names(7)).toEqual(['Dev', 'Java & Spring', 'Infra & DevOps', 'Lille']);
    expect(names(1)).toEqual(['Infra & DevOps', 'Kubernetes', 'Lille']);
    expect(names(4)).toEqual(['Dev', 'Infra & DevOps', 'Kubernetes', 'Lille']);
  });

  test('every category for a new one', () => {
    expect(names(null)).toEqual(['Dev', 'Java & Spring', 'Infra & DevOps', 'Kubernetes', 'Lille']);
  });
});
