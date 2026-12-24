import { NO_FILTER, type LibraryFilterState } from './filters';
import { itemFiltersOf, offeredBy, scopeTitle, type ListScope } from './scope';

const DEV: ListScope = { kind: 'category', id: 1, name: 'Dev', colour: '#3A5BC7' };
const RECIPE: ListScope = { kind: 'type', id: 'recipe', name: 'Recette' };
const HELM: ListScope = { kind: 'tag', id: 8, name: 'helm' };
const OCTOBER: ListScope = { kind: 'period', title: 'Octobre 2025', from: 1_000, before: 2_000 };
const WEEK: ListScope = { kind: 'period', title: 'Cette semaine', from: 3_000, before: null };

/** What the copy is asked for, without the filters left out. */
const asked = (
  scope: ListScope,
  filters: Partial<LibraryFilterState> = {},
  narrowedTo: number | null = null,
) => {
  const all = itemFiltersOf(scope, narrowedTo, { ...NO_FILTER, ...filters });
  return Object.fromEntries(
    Object.entries(all).filter(
      ([, value]) => value !== undefined && value !== false && String(value) !== '',
    ),
  );
};

describe('A list is named by what it was opened on', () => {
  test.each<[ListScope, string]>([
    [{ kind: 'all' }, 'Tous les éléments'],
    [{ kind: 'toRead' }, 'À lire'],
    [{ kind: 'inProgress' }, 'En cours'],
    [{ kind: 'pinned' }, 'Épinglés'],
    [{ kind: 'unsorted' }, 'À trier'],
    [DEV, 'Dev'],
    [RECIPE, 'Recette'],
    [HELM, 'helm'],
    [OCTOBER, 'Octobre 2025'],
  ])('%j', (scope, title) => {
    expect(scopeTitle(scope)).toBe(title);
  });

  test('a name the AI wrote over several lines is on one', () => {
    expect(scopeTitle({ kind: 'tag', id: 1, name: 'pain\nfrais' })).toBe('pain frais');
  });
});

describe('The copy is asked for what the list names and its filters', () => {
  test.each<[ListScope, Record<string, unknown>]>([
    [{ kind: 'all' }, {}],
    [{ kind: 'toRead' }, { readStatus: 'to_read' }],
    [{ kind: 'inProgress' }, { readStatus: 'in_progress' }],
    [{ kind: 'pinned' }, { pinned: true }],
    [{ kind: 'unsorted' }, { unsorted: true }],
    [DEV, { categoryId: 1 }],
    [RECIPE, { type: 'recipe' }],
    [HELM, { tagIds: [8] }],
    [OCTOBER, { capturedFrom: 1_000, capturedBefore: 2_000 }],
    [WEEK, { capturedFrom: 3_000 }],
  ])('%j, its pinned items first', (scope, expected) => {
    expect(asked(scope)).toEqual({ ...expected, pinnedFirst: true });
  });

  test('a subcategory takes the place of its category', () => {
    expect(asked(DEV, {}, 2)).toEqual({ categoryId: 2, pinnedFirst: true });
  });

  test('the filters are added to what the list names', () => {
    const filters = {
      q: 'kube',
      pinned: true,
      readStatus: 'read',
      type: { id: 'tutorial', name: 'Tuto' },
      tags: [{ id: 9, name: 'nas' }],
    } as const;

    expect(asked(DEV, { ...filters, tags: [...filters.tags] })).toEqual({
      q: 'kube',
      pinned: true,
      readStatus: 'read',
      type: 'tutorial',
      categoryId: 1,
      tagIds: [9],
      pinnedFirst: true,
    });
    expect(asked(HELM, { tags: [...filters.tags] })).toMatchObject({ tagIds: [8, 9] });
    expect(
      asked({ kind: 'all' }, { unsorted: true, category: { id: 3, name: 'Cuisine' } }),
    ).toEqual({ unsorted: true, categoryId: 3, pinnedFirst: true });
  });

  test('a blank search asks for nothing', () => {
    expect(asked({ kind: 'all' }, { q: '  ' })).toEqual({ pinnedFirst: true });
  });
});

describe('The sheet offers nothing the list already names', () => {
  const everything = {
    pinned: true,
    readStatus: true,
    unsorted: true,
    category: true,
    type: true,
    tags: true,
    exceptTag: null,
  };

  test.each<[ListScope, Partial<ReturnType<typeof offeredBy>>]>([
    [{ kind: 'all' }, {}],
    [{ kind: 'toRead' }, { readStatus: false }],
    [{ kind: 'inProgress' }, { readStatus: false }],
    [{ kind: 'pinned' }, { pinned: false }],
    [{ kind: 'unsorted' }, { unsorted: false, category: false }],
    [DEV, { unsorted: false, category: false }],
    [RECIPE, { type: false }],
    [HELM, { exceptTag: 8 }],
    // The dates of an item say nothing of its pin, its status, its category, its type nor its tags.
    [OCTOBER, {}],
  ])('%j', (scope, left) => {
    expect(offeredBy(scope)).toEqual({ ...everything, ...left });
  });
});
