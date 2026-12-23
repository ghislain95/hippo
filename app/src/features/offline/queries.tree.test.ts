import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  genericFiche,
  lastPage,
  middlePage,
  recipeFiche,
  type Category,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import {
  setUp,
  storedToken,
  syncLast,
  syncPages,
  tearDown,
  type Harness,
} from '@/features/offline/__fixtures__/harness';
import { flattenTree } from '@/features/offline/categoryTree';
import {
  countItems,
  getItem,
  listCategories,
  listContentTypes,
  listDates,
  listItems,
  listTags,
} from '@/features/offline/queries';

afterEach(tearDown);

const ROOT = aCategory(1, 'Cuisine');
const SUB = aCategory(2, 'Desserts', { parent_id: 1 });

/** The rows of the tree in order: the names from the root down, then the count. */
async function treeRows(h: Harness): Promise<[string[], number][]> {
  return flattenTree(await listCategories(h.db)).map(({ category, parents }) => [
    [...parents, category].map((c) => c.name),
    category.item_count,
  ]);
}

describe('Categories, types and tags carry counts computed from the copy', () => {
  test('A category counts the items of its subcategories', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        items: [anItem({ category_id: 1 }), anItem({ category_id: 2 }), anItem({ category_id: 2 })],
        categories: [{ ...ROOT, item_count: 0 }, SUB],
      },
      'T1',
    );

    const tree = await listCategories(h.db);

    expect(tree).toHaveLength(1);
    expect(tree[0]).toMatchObject({ id: 1, item_count: 3 });
    expect(tree[0]?.subcategories).toEqual([expect.objectContaining({ id: 2, item_count: 2 })]);
  });

  test('Counts follow the copy, not the server', async () => {
    const h = await setUp();
    await syncLast(
      h,
      { items: [anItem({ tag_ids: [1] }), anItem({ tag_ids: [1] })], tags: [aTag(1, 'helm', 7)] },
      'T1',
    );

    expect(await listTags(h.db)).toEqual([{ id: 1, name: 'helm', item_count: 2 }]);
  });

  test('A deleted item no longer counts', async () => {
    const h = await setUp();
    const [first, second] = [
      anItem({ content_type: 'recipe' }),
      anItem({ content_type: 'recipe' }),
    ];
    await syncLast(
      h,
      {
        items: [first, second],
        contentTypes: [aContentType('recipe', 'Recette', { item_count: 2 })],
      },
      'T1',
    );

    await syncLast(h, { deletedItems: [first.id] }, 'T2');

    expect(await listContentTypes(h.db)).toEqual([
      expect.objectContaining({ key: 'recipe', name: 'Recette', item_count: 1 }),
    ]);
  });

  test('A subcategory whose category was deleted stays in the tree', async () => {
    const h = await setUp();
    await syncLast(h, { items: [anItem({ category_id: 2 })], categories: [ROOT, SUB] }, 'T1');

    await syncLast(h, { deletedCategories: [1] }, 'T2');

    const tree = await listCategories(h.db);
    expect(tree).toEqual([expect.objectContaining({ id: 2, item_count: 1, subcategories: [] })]);
  });

  test('A category counts the items of every level below', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        items: [9, 1, 2].map((id) => anItem({ category_id: id })),
        categories: [
          aCategory(2, 'Java & Spring', { parent_id: 1 }),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(9, 'Tech'),
        ],
      },
      'T1',
    );

    expect(await treeRows(h)).toEqual([
      [['Tech'], 3],
      [['Tech', 'Dev'], 2],
      [['Tech', 'Dev', 'Java & Spring'], 1],
    ]);
  });

  test('An item in several categories counts once in each and above them', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        items: [
          anItem({ category_id: 1, secondary_category_ids: [2, 5] }),
          anItem({ category_id: 1 }),
        ],
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(2, 'IA', { parent_id: 9 }),
          aCategory(5, 'Cuisine'),
        ],
      },
      'T1',
    );

    expect(await treeRows(h)).toEqual([
      [['Cuisine'], 1],
      [['Tech'], 2],
      [['Tech', 'Dev'], 2],
      [['Tech', 'IA'], 1],
    ]);
  });

  test('a deleted item leaves none of its categories', async () => {
    const h = await setUp();
    const item = anItem({ category_id: 1, secondary_category_ids: [2] });
    await syncLast(h, { items: [item], categories: [ROOT, SUB] }, 'T1');
    const others = () => h.db.all('SELECT category_id FROM item_categories');
    expect(await others()).toEqual([{ category_id: 2 }]);

    await syncLast(h, { deletedItems: [item.id] }, 'T2');

    // No screen counts a row without its item: only the table tells that it is gone.
    expect(await others()).toEqual([]);

    expect(await treeRows(h)).toEqual([
      [['Cuisine'], 0],
      [['Cuisine', 'Desserts'], 0],
    ]);
  });

  test('Categories left under each other halfway through a sync are still given', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        items: [1, 9, 9].map((id) => anItem({ category_id: id })),
        categories: [aCategory(9, 'Tech'), aCategory(1, 'Dev', { parent_id: 9 })],
      },
      'T1',
    );

    // Dev, recoloured last, comes on the page the cut leaves out.
    h.server.answer(
      answers.page(middlePage({ categories: [aCategory(9, 'Tech', { parent_id: 1 })] }, 'C1')),
      answers.noAnswer(),
    );
    await h.engine.sync();
    const halfway = [
      [['Dev'], 3],
      [['Dev', 'Tech'], 2],
    ];
    expect(await treeRows(h)).toEqual(halfway);

    await syncLast(h, { categories: [aCategory(1, 'Dev', { color: '#AA0000' })] }, 'T2');
    expect(await treeRows(h)).toEqual(halfway);
    const [dev] = await listCategories(h.db);
    expect(dev).toMatchObject({ id: 1, parent_id: null, color: '#AA0000' });
  });

  test('roots and subcategories come by name', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          aCategory(3, 'Voyages'),
          aCategory(1, 'Cuisine'),
          aCategory(4, 'Tartes', { parent_id: 1 }),
          aCategory(5, 'Entrées', { parent_id: 1 }),
          aCategory(2, 'Dev'),
        ],
      },
      'T1',
    );

    const tree = await listCategories(h.db);

    expect(tree.map((root) => root.name)).toEqual(['Cuisine', 'Dev', 'Voyages']);
    expect(tree[0]?.subcategories.map((sub) => sub.name)).toEqual(['Entrées', 'Tartes']);
  });
});

describe('The copy gives the categories in the order of the user', () => {
  /** The paths of the tree, in order. */
  const order = async (h: Harness) => (await treeRows(h)).map(([names]) => names.join(' › '));

  test('Arranged siblings come first, then the others by name', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          aCategory(1, 'Zéro déchet', { parent_id: 9 }),
          aCategory(2, 'Dev', { parent_id: 9, position: 2 }),
          aCategory(3, 'Écologie', { parent_id: 9 }),
          aCategory(4, 'IA', { parent_id: 9, position: 1 }),
          aCategory(5, 'Cloud', { parent_id: 9 }),
          aCategory(9, 'Tech'),
        ],
      },
      'T1',
    );

    expect(await order(h)).toEqual([
      'Tech',
      'Tech › IA',
      'Tech › Dev',
      'Tech › Cloud',
      'Tech › Écologie',
      'Tech › Zéro déchet',
    ]);
  });

  test('Siblings never arranged come by name whatever the others do', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          aCategory(3, 'Cuisine', { position: 2 }),
          aCategory(9, 'Tech', { position: 1 }),
          aCategory(1, 'Java', { parent_id: 9 }),
          aCategory(2, 'Go', { parent_id: 9 }),
        ],
      },
      'T1',
    );

    expect(await order(h)).toEqual(['Tech', 'Tech › Go', 'Tech › Java', 'Cuisine']);
  });

  test('A copy filled before the positions keeps its order', async () => {
    const h = await setUp();
    /** A category as a server older than the positions answered it. */
    const older = (category: Category): Category => {
      const row: Partial<Category> = { ...category };
      delete row.position;
      return row as Category;
    };
    const tech = aCategory(9, 'Tech');
    await syncLast(
      h,
      { categories: [tech, aCategory(3, 'Cuisine'), aCategory(4, 'Maison')].map(older) },
      'T1',
    );
    expect(await order(h)).toEqual(['Cuisine', 'Maison', 'Tech']);
    expect((await listCategories(h.db)).map((root) => root.position)).toEqual([null, null, null]);

    await syncLast(h, { categories: [{ ...tech, position: 1 }] }, 'T2');

    expect(await order(h)).toEqual(['Tech', 'Cuisine', 'Maison']);
  });

  test('Positions half received still give every category', async () => {
    const h = await setUp();
    const tech = aCategory(9, 'Tech', { position: 3 });
    await syncLast(
      h,
      {
        categories: [
          tech,
          aCategory(5, 'Voyages', { position: 1 }),
          aCategory(3, 'Cuisine', { position: 2 }),
        ],
      },
      'T1',
    );

    h.server.answer(
      answers.page(middlePage({ categories: [{ ...tech, position: 1 }] }, 'C1')),
      answers.noAnswer(),
    );
    await h.engine.sync();

    expect(await order(h)).toEqual(['Tech', 'Voyages', 'Cuisine']);
  });
});

describe("A category's colour is its own, else that of the nearest category above", () => {
  test('A subcategory takes the new colour of its root', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          { ...ROOT, color: '#3A7D44', display_color: '#3A7D44' },
          { ...SUB, display_color: '#3A7D44' },
        ],
      },
      'T1',
    );

    await syncLast(
      h,
      { categories: [{ ...ROOT, color: '#AA0000', display_color: '#AA0000' }] },
      'T2',
    );

    const [root] = await listCategories(h.db);
    expect(root?.subcategories[0]?.display_color).toBe('#AA0000');
  });

  test('A subcategory follows its root when the root loses its colour', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          { ...ROOT, color: '#3A7D44', display_color: '#3A7D44' },
          { ...SUB, display_color: '#3A7D44' },
        ],
      },
      'T1',
    );

    await syncLast(h, { categories: [{ ...ROOT, color: null, display_color: '#3A5BC7' }] }, 'T2');

    const [root] = await listCategories(h.db);
    expect(root?.display_color).toBe('#3A5BC7');
    expect(root?.subcategories[0]?.display_color).toBe('#3A5BC7');
  });

  test('A subcategory keeps its own colour', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          { ...ROOT, color: '#3A7D44', display_color: '#3A7D44' },
          { ...SUB, color: '#123456', display_color: '#123456' },
        ],
      },
      'T1',
    );

    const [root] = await listCategories(h.db);
    expect(root?.subcategories[0]?.display_color).toBe('#123456');
  });

  test('A category without any colour takes the colour the server sent', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          { ...ROOT, display_color: '#3A5BC7' },
          { ...SUB, display_color: '#3A5BC7' },
        ],
      },
      'T1',
    );

    const [root] = await listCategories(h.db);
    expect(root?.display_color).toBe('#3A5BC7');
    expect(root?.subcategories[0]?.display_color).toBe('#3A5BC7');
  });

  test('A category takes the colour of the nearest category above that has one', async () => {
    const h = await setUp();
    const tech = aCategory(9, 'Tech', { color: '#3A7D44', display_color: '#3A7D44' });
    await syncLast(
      h,
      {
        categories: [
          tech,
          aCategory(1, 'Dev', { parent_id: 9, display_color: '#3A7D44' }),
          aCategory(2, 'Java & Spring', { parent_id: 1, display_color: '#3A7D44' }),
          aCategory(3, 'IA', { parent_id: 9, color: '#123456', display_color: '#123456' }),
          aCategory(4, 'Modèles', { parent_id: 3, display_color: '#123456' }),
        ],
      },
      'T1',
    );

    await syncLast(
      h,
      { categories: [{ ...tech, color: '#AA0000', display_color: '#AA0000' }] },
      'T2',
    );

    const colours = flattenTree(await listCategories(h.db)).map(({ category }) => [
      category.name,
      category.display_color,
    ]);
    expect(Object.fromEntries(colours)).toEqual({
      Tech: '#AA0000',
      Dev: '#AA0000',
      'Java & Spring': '#AA0000',
      IA: '#123456',
      Modèles: '#123456',
    });
  });
});

describe("A category's icon is its own, else that of the nearest category above", () => {
  /** The icon shown for each category of the copy, by name. */
  async function icons(h: Harness): Promise<Record<string, string>> {
    return Object.fromEntries(
      flattenTree(await listCategories(h.db)).map(({ category }) => [
        category.name,
        category.display_icon,
      ]),
    );
  }

  /** A category as a server older than the icons answers it. */
  function withoutIcons(category: Category): Category {
    const older: Partial<Category> = { ...category };
    delete older.icon;
    delete older.display_icon;
    return older as Category;
  }

  const CHOUX = aCategory(3, 'Choux', { parent_id: 2 });

  test('A subcategory takes the new icon of the category above', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          { ...ROOT, icon: 'book', display_icon: 'book' },
          { ...SUB, display_icon: 'book' },
          { ...CHOUX, display_icon: 'book' },
        ],
      },
      'T1',
    );

    await syncLast(h, { categories: [{ ...ROOT, icon: 'film', display_icon: 'film' }] }, 'T2');

    expect(await icons(h)).toEqual({ Cuisine: 'film', Desserts: 'film', Choux: 'film' });
  });

  test('A subcategory keeps its own icon', async () => {
    const h = await setUp();
    await syncLast(
      h,
      {
        categories: [
          { ...ROOT, icon: 'book', display_icon: 'book' },
          { ...SUB, icon: 'film', display_icon: 'film' },
        ],
      },
      'T1',
    );

    expect(await icons(h)).toEqual({ Cuisine: 'book', Desserts: 'film' });
  });

  test('A category whose parent is not in the copy takes the icon the server sent', async () => {
    const h = await setUp();
    await syncLast(h, { categories: [{ ...SUB, display_icon: 'book' }, CHOUX] }, 'T1');

    expect(await icons(h)).toEqual({ Desserts: 'book', Choux: 'book' });
  });

  test('A copy filled before the icons shows folders, then the icons', async () => {
    const h = await setUp();
    const item = anItem({ category_id: 2 });
    await syncLast(
      h,
      {
        items: [item],
        categories: [ROOT, SUB, CHOUX, aCategory(4, 'Voyages')].map(withoutIcons),
      },
      'T1',
    );
    const folders = { Cuisine: 'folder', Desserts: 'folder', Choux: 'folder', Voyages: 'folder' };
    expect(await icons(h)).toEqual(folders);
    const sentBefore = h.server.requests.length;

    await syncLast(h, { categories: [{ ...SUB, icon: 'book', display_icon: 'book' }] }, 'T2');

    expect(await icons(h)).toEqual({ ...folders, Desserts: 'book', Choux: 'book' });
    expect(await getItem(h.db, item.id)).toEqual(item);
    // One incremental sync, from the token the copy had.
    expect(h.server.requests.slice(sentBefore)).toEqual([
      expect.objectContaining({ syncToken: 'T1', cursor: null }),
    ]);
    expect(await storedToken(h.db)).toBe('T2');
  });
});

describe('An item is read complete from the copy', () => {
  test('An item is read with its fiche', async () => {
    const h = await setUp();
    const recipe = anItem({
      title: 'Pâtes au citron et au parmesan',
      content_type: 'recipe',
      fiche: recipeFiche,
      tag_ids: [1, 2],
      category_id: 24,
    });
    await syncLast(h, { items: [recipe] }, 'T1');

    expect(await getItem(h.db, recipe.id)).toEqual(recipe);
  });

  test('An unknown id gives nothing', async () => {
    const h = await setUp();
    await syncLast(h, { items: [anItem()] }, 'T1');

    expect(await getItem(h.db, anItem().id)).toBeNull();
  });
});

describe('The copy holds a year of captures', () => {
  /** A copy of 10 000 items, one an hour. */
  async function yearOfCaptures(): Promise<Harness> {
    const h = await setUp();
    const total = 10_000;
    const perPage = 100;
    const pages = Array.from({ length: total / perPage }, (_, p) => {
      const items = Array.from({ length: perPage }, (_, i) => {
        const n = p * perPage + i;
        return anItem({
          title: n % 50 === 0 ? `Tarte tatin ${n}` : `Élément ${n}`,
          content_ok: n % 4 === 0 ? null : true,
          fiche: genericFiche(`Résumé fictif de l'élément ${n}, avec quelques mots.`),
          created_at: new Date(Date.parse('2025-06-01T00:00:00Z') + n * 3_600_000).toISOString(),
        });
      });
      return p === total / perPage - 1
        ? lastPage({ items }, 'T1')
        : middlePage({ items }, `C${p + 1}`);
    });
    await syncPages(h, ...pages);
    return h;
  }

  test('10 000 items are listed and searched quickly', async () => {
    const h = await yearOfCaptures();

    let started = Date.now();
    const list = await listItems(h.db, { limit: 50 });
    const listMs = Date.now() - started;
    started = Date.now();
    const found = await listItems(h.db, { q: 'tatin', limit: 50 });
    const searchMs = Date.now() - started;
    started = Date.now();
    const ready = await listItems(h.db, { readStatus: 'to_read', hasFiche: true, limit: 5 });
    const readyCount = await countItems(h.db, { readStatus: 'to_read', hasFiche: true });
    const readyMs = Date.now() - started;
    started = Date.now();
    const foundCount = await countItems(h.db, { q: 'tatin' });
    const countMs = Date.now() - started;

    expect(list).toHaveLength(50);
    expect(found).toHaveLength(50);
    expect(ready).toHaveLength(5);
    expect(readyCount).toBe(7_500);
    expect(foundCount).toBe(200);
    // Generous bounds, against a regression of an order of magnitude, not a benchmark.
    expect(listMs).toBeLessThan(1000);
    expect(searchMs).toBeLessThan(1000);
    expect(readyMs).toBeLessThan(1000);
    expect(countMs).toBeLessThan(1000);
  }, 60_000);

  test('A year of captures is dated quickly', async () => {
    const h = await yearOfCaptures();

    let started = Date.now();
    const dates = await listDates(h.db, { pinnedFirst: true });
    const datesMs = Date.now() - started;
    started = Date.now();
    const counts = [];
    for (const filters of [
      { readStatus: 'to_read' },
      { readStatus: 'in_progress' },
      { pinned: true },
      { unsorted: true },
      {},
    ] as const) {
      counts.push(await countItems(h.db, filters));
    }
    const countsMs = Date.now() - started;

    expect(dates).toHaveLength(10_000);
    expect(counts).toEqual([10_000, 0, 0, 10_000, 10_000]);
    expect(datesMs).toBeLessThan(1000);
    expect(countsMs).toBeLessThan(1000);
  }, 60_000);
});
