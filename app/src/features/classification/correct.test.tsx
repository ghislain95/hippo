// The Corriger sheet (item-fiche design D16): the category or À trier, the type and the tags of an
// item, each changed field written alone through the queue (RG-58, RG-60, RG-73, RG-102). Opened
// from the fiche's menu, or by an item id: the review opens it the same way.
import { fireEvent, screen } from 'expo-router/testing-library';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  lastPage,
  startingContentTypes,
  type Item,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseFromMenu,
  press,
  renderApp,
  settle,
  styleOf,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { busyCopy, following } from './__fixtures__/followedItem';
import { correctionHref } from './index';

const DEV = 1;
const JAVA = 2;
const CUISINE = 3;
const KUBERNETES = 4;

const library: PageContent = {
  categories: [
    aCategory(DEV, 'Dev'),
    aCategory(JAVA, 'Java & Spring', { parent_id: DEV }),
    aCategory(CUISINE, 'Cuisine'),
    aCategory(KUBERNETES, 'Kubernetes', {
      parent_id: DEV,
      status: 'proposed',
      proposal_reason: 'Trois éléments en parlent.',
    }),
  ],
  contentTypes: [
    ...startingContentTypes(),
    aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
  ],
  tags: [aTag(1, 'java'), aTag(2, 'spring-boot')],
};

const anItemIn = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Virtual threads',
    category_id: DEV,
    content_type: 'tech_article',
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
    ...overrides,
  });

/** The server accepts every write and answers `item` at each sync after the launch. */
function serverWith(item: Item | null): Pick<AppOptions, 'server' | 'writes'> {
  return {
    server: (server) => {
      server.answer(answers.page(lastPage({}, 'T2')));
      if (item !== null) {
        server.fallback = () => answers.page(lastPage({ items: [item] }, 'T3'));
      }
    },
    writes: (writes) => {
      writes.fallback = () => writeAnswers.ok(item ?? {});
    },
  };
}

const sheet = () => within(screen.getByTestId('correct-sheet'));
const fiche = () => within(screen.getByTestId('fiche-scroll'));
const row = (label: string) => sheet().getByRole('button', { name: new RegExp(`^${label}, `) });
const types = () => within(screen.getByTestId('type-choices')).getAllByRole('button');
const typeChoice = (name: string) =>
  within(screen.getByTestId('type-choices')).getByRole('button', {
    name: new RegExp(`^${name}, `),
  });
/** The box of a category, or its whole row when it has no subcategory. */
const box = (name: string) => sheet().getByRole('checkbox', { name: new RegExp(`^${name}(, |$)`) });
/** Unfolds a category, from its row. */
const unfold = (name: string) =>
  press(sheet().getByRole('button', { name: new RegExp(`^${name}, `), expanded: false }));
const filed = (main: number | null, ...others: number[]) => ({
  category_id: main,
  secondary_category_ids: others,
});
const ok = () => press(screen.getByRole('button', { name: 'OK' }));
const patches = (app: App) =>
  app.writes.requests.filter((r) => r.method === 'PATCH').map((r) => r.body);

/** Opens the fiche of `item`, then its Corriger sheet. */
async function correct(
  item: Item,
  options: Pick<AppOptions, 'server' | 'writes'> = {},
  content: PageContent = library,
) {
  const app = await openFiche([item], { content, ...options });
  await chooseFromMenu('Corriger…');
  return app;
}

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The Corriger sheet corrects the categories, the type and the tags', () => {
  test('Corriger shows the current values', async () => {
    const item = anItemIn({ category_id: JAVA, tag_ids: [1] });
    const app = await correct(item);

    expect(app.pathname()).toBe(`/correct/${item.id}`);
    expect(sheet().getByText('Java & Spring')).toBeVisible();
    expect(sheet().getByText('Article technique')).toBeVisible();
    expect(sheet().getByText('java')).toBeVisible();
  });

  test('OK writes only the field that changed', async () => {
    const item = anItemIn();
    const app = await correct(item, serverWith({ ...item, category_id: CUISINE }));

    await press(row('Catégorie'));
    await press(box('Dev'));
    await press(box('Cuisine'));
    await ok();
    await settle();

    expect(patches(app)).toEqual([filed(CUISINE)]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByText('Cuisine')).toBeVisible();
  });

  test('Two changed fields are written apart', async () => {
    const item = anItemIn();
    const app = await correct(
      item,
      serverWith({ ...item, secondary_category_ids: [CUISINE], content_type: 'tutorial' }),
    );

    await press(row('Type'));
    await press(typeChoice('Tutoriel'));
    await press(row('Catégorie'));
    await press(box('Cuisine'));
    await ok();
    await settle();

    expect(patches(app)).toHaveLength(2);
    expect(patches(app)).toEqual(
      expect.arrayContaining([{ content_type: 'tutorial' }, filed(DEV, CUISINE)]),
    );
  });

  test('A proposed category is marked and can be chosen', async () => {
    const item = anItemIn();
    const app = await correct(item, serverWith({ ...item, secondary_category_ids: [KUBERNETES] }));

    await press(row('Catégorie'));
    await unfold('Dev');
    expect(within(box('Kubernetes')).getByText('Proposée')).toBeVisible();
    expect(
      screen.getByText("Une correction n'est jamais défaite par une réanalyse."),
    ).toBeVisible();
    await press(box('Kubernetes'));
    await ok();
    await settle();

    expect(patches(app)).toEqual([filed(DEV, KUBERNETES)]);
  });

  test('the category choice unfolds every level, each set in further than its parent', async () => {
    const item = anItemIn({ category_id: null });
    const spring = aCategory(5, 'Spring Boot', { parent_id: JAVA });
    const app = await correct(item, serverWith({ ...item, category_id: 5 }), {
      ...library,
      categories: [...(library.categories ?? []), spring],
    });

    await press(row('Catégorie'));
    await unfold('Dev');
    await unfold('Java & Spring');
    const listed = sheet().getAllByRole('checkbox');
    expect(listed.map((c) => String(c.props.accessibilityLabel).split(', ')[0])).toEqual([
      'Cuisine',
      'Dev',
      'Java & Spring',
      'Spring Boot',
      'Kubernetes',
    ]);
    const { lg, sm } = tokens.spacing;
    expect(listed.map((c) => styleOf(c).paddingLeft)).toEqual([
      lg,
      lg,
      lg + sm,
      lg + 2 * sm,
      lg + sm,
    ]);
    await press(box('Spring Boot'));
    await ok();
    await settle();

    expect(patches(app)).toEqual([filed(5)]);
  });

  test('The category choice tells apart two categories of the same name', async () => {
    await correct(
      anItemIn({ category_id: null }),
      {},
      {
        ...library,
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(2, 'Outils', { parent_id: 1 }),
          aCategory(5, 'Maison'),
          aCategory(6, 'Outils', { parent_id: 5 }),
          aCategory(7, 'Outillage', { parent_id: 5, status: 'proposed' }),
        ],
      },
    );

    await press(row('Catégorie'));
    await unfold('Tech');
    await unfold('Dev');
    await unfold('Maison');

    expect(
      sheet()
        .getAllByRole('checkbox')
        .map((c) => c.props.accessibilityLabel),
    ).toEqual([
      'Maison',
      'Outillage, dans Maison, proposée, 0 élément',
      'Outils, dans Maison, 0 élément',
      'Tech',
      'Dev, dans Tech',
      'Outils, dans Tech › Dev, 0 élément',
    ]);
    expect(sheet().getAllByText('Outils')).toHaveLength(2);
  });

  test('The type choice lists the types with their proposals', async () => {
    await correct(anItemIn());

    await press(row('Type'));

    expect(types()).toHaveLength(8);
    expect(within(typeChoice('Guide vidéo')).getByText('Proposé')).toBeVisible();
    expect(within(typeChoice('Recette')).queryByText('Proposé')).toBeNull();
  });

  test('Annuler and an unchanged value write nothing', async () => {
    const item = anItemIn();
    const app = await correct(item, serverWith(null));

    await press(row('Catégorie'));
    await press(box('Cuisine'));
    await press(screen.getByRole('button', { name: 'Corriger' }));
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, Dev, Cuisine');
    await press(screen.getByRole('button', { name: 'Annuler' }));
    expect(app.pathname()).toBe(`/item/${item.id}`);
    await chooseFromMenu('Corriger…');
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, Dev');
    await ok();
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(app.writes.requests).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('The sheet opens by an item id', async () => {
    const item = anItemIn({ category_id: JAVA, tag_ids: [1] });
    await renderApp({
      content: { ...library, items: [item] },
      initialUrl: String(correctionHref(item.id)),
    });
    expect(sheet().getByText('Java & Spring')).toBeVisible();
    expect(sheet().getByText('Article technique')).toBeVisible();

    await renderApp({
      content: { ...library, items: [item] },
      initialUrl: String(correctionHref('01JB8Z6Q4M1X2Y3Z4A99999999')),
    });
    expect(sheet().getByText("Cet élément n'est plus dans ta bibliothèque.")).toBeVisible();
  });
});

describe('Every category of an item is corrected in the tree of Ranger', () => {
  const IA = 7;
  const INFRA = 8;
  const content: PageContent = {
    ...library,
    categories: [...(library.categories ?? []), aCategory(IA, 'IA'), aCategory(INFRA, 'Infra')],
  };

  test('Unchecking its only category puts the item in À trier with OK', async () => {
    const item = anItemIn();
    const app = await correct(item, serverWith({ ...item, category_id: null }));

    await press(row('Catégorie'));
    await press(box('Dev'));
    expect(sheet().getByText("Sans catégorie, l'élément est dans À trier.")).toBeVisible();
    await press(screen.getByRole('button', { name: 'Corriger' }));
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, À trier');
    await settle();
    expect(patches(app)).toEqual([]);
    await ok();
    await settle();

    expect(patches(app)).toEqual([filed(null)]);
  });

  test('Several categories are corrected at once with OK', async () => {
    const item = anItemIn({ category_id: IA });
    const app = await correct(
      item,
      serverWith({ ...item, secondary_category_ids: [INFRA] }),
      content,
    );

    await press(row('Catégorie'));
    await press(box('Infra'));
    await press(screen.getByRole('button', { name: 'Corriger' }));
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, IA, Infra');
    await ok();
    await settle();

    expect(patches(app)).toEqual([filed(IA, INFRA)]);
    expect(fiche().getByText('Aussi dans Infra')).toBeVisible();
  });

  test('checked then unchecked again, the categories are not written', async () => {
    const item = anItemIn({ category_id: IA, secondary_category_ids: [INFRA] });
    const app = await correct(item, serverWith(null), content);

    await press(row('Catégorie'));
    await press(box('Infra'));
    await press(box('Infra'));
    await ok();
    await settle();

    expect(patches(app)).toEqual([]);
  });

  test('A category of the draft deleted meanwhile leaves the others', async () => {
    const item = anItemIn({ category_id: IA });
    const app = await correct(item, serverWith(null), content);
    await press(row('Catégorie'));
    for (const name of ['Cuisine', 'Infra', 'Dev', 'IA']) {
      await press(box(name));
    }
    await press(screen.getByRole('button', { name: 'Corriger' }));
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, Cuisine, Infra, Dev');

    await app.syncs({ deletedCategories: [INFRA] }, 'T3');
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, Cuisine, Dev');
    // Its main one now: the first of the others takes its place.
    await app.syncs({ deletedCategories: [CUISINE] }, 'T4');
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, Dev');
    await ok();
    await settle();

    expect(patches(app)).toEqual([filed(DEV)]);
  });

  test('A draft left without any category goes back to those of the item', async () => {
    const item = anItemIn({ category_id: IA });
    const app = await correct(item, serverWith(null), content);
    await press(row('Catégorie'));
    await press(box('Cuisine'));
    await press(box('IA'));
    await press(screen.getByRole('button', { name: 'Corriger' }));
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, Cuisine');

    await app.syncs({ deletedCategories: [CUISINE] }, 'T3');
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, IA');
    await ok();
    await settle();

    expect(patches(app)).toEqual([]);
  });

  test('a draft emptied by hand stays in À trier when a category goes', async () => {
    const item = anItemIn({ category_id: IA });
    const app = await correct(item, serverWith(null), content);
    await press(row('Catégorie'));
    await press(box('IA'));
    await press(screen.getByRole('button', { name: 'Corriger' }));

    await app.syncs({ deletedCategories: [CUISINE] }, 'T3');
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, À trier');
    await ok();
    await settle();

    expect(patches(app)).toEqual([filed(null)]);
  });

  test('A category merged meanwhile gives its place in the draft', async () => {
    const item = anItemIn({ category_id: IA });
    const moved = { ...item, category_id: INFRA };
    const app = await correct(item, serverWith(moved), content);
    await press(row('Catégorie'));
    await press(box('Cuisine'));

    await app.syncs({ items: [moved], deletedCategories: [IA] }, 'T3');
    await press(screen.getByRole('button', { name: 'Corriger' }));
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, Infra, Cuisine');
    await ok();
    await settle();

    expect(patches(app)).toEqual([filed(INFRA, CUISINE)]);
  });

  test('a category merged meanwhile, untouched here, is not written', async () => {
    const item = anItemIn({ category_id: IA });
    const moved = { ...item, category_id: INFRA };
    const app = await correct(item, serverWith(moved), content);
    await press(row('Type'));
    await press(typeChoice('Tutoriel'));

    await app.syncs({ items: [moved], deletedCategories: [IA] }, 'T3');
    expect(row('Catégorie').props.accessibilityLabel).toBe('Catégorie, Infra');
    await ok();
    await settle();

    expect(patches(app)).toEqual([{ content_type: 'tutorial' }]);
  });

  test('opened again before the copy has its last correction, it starts from it', async () => {
    const item = anItemIn({ category_id: IA, tag_ids: [1] });
    const app = await openFiche([item], { content, ...serverWith(null) });
    app.writes.networkOff = true;
    const free = busyCopy(app);
    const writes = createItemWrites(app.engine);
    void writes.setFiling(item.id, { main: CUISINE, others: [INFRA] });
    void writes.setTags(item.id, ['java', 'nouveau']);
    void writes.setContentType(item.id, 'tutorial');

    await chooseFromMenu('Corriger…');

    expect(['Catégorie', 'Type', 'Tags'].map((of) => row(of).props.accessibilityLabel)).toEqual([
      'Catégorie, Cuisine, Infra',
      'Type, Tutoriel',
      'Tags, java, nouveau',
    ]);
    await free();
  });

  test('OK keeps every changed field at once, before the copy shows them', async () => {
    const item = anItemIn({ category_id: IA });
    const app = await correct(item, serverWith(null), content);
    app.writes.networkOff = true;
    await press(row('Catégorie'));
    await press(box('Cuisine'));
    await press(screen.getByRole('button', { name: 'Corriger' }));
    await press(row('Type'));
    await press(typeChoice('Tutoriel'));
    const free = busyCopy(app);

    await ok();

    expect((await app.queue.pending()).map(({ body }) => body)).toEqual([
      filed(IA, CUISINE),
      { content_type: 'tutorial' },
    ]);
    await free();
    expect(app.pathname()).toBe(`/item/${item.id}`);
  });
});

describe('A correction the iPhone could not keep is said', () => {
  /** The categories, the type and a tag changed, the sheet back on its rows. */
  async function changeAll(): Promise<void> {
    await press(row('Catégorie'));
    await press(box('Cuisine'));
    await press(screen.getByRole('button', { name: 'Corriger' }));
    await press(row('Type'));
    await press(typeChoice('Tutoriel'));
  }
  const shown = () => ['Catégorie', 'Type'].map((of) => row(of).props.accessibilityLabel);

  test('OK that could not be kept leaves the sheet open with its draft', async () => {
    const item = anItemIn();
    const app = await correct(item, following(item));
    await changeAll();
    // The categories only: the type is kept.
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));

    await ok();
    await settle();

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(app.pathname()).toBe(`/correct/${item.id}`);
    expect(shown()).toEqual(['Catégorie, Dev, Cuisine', 'Type, Tutoriel']);
    expect(patches(app)).toEqual([{ content_type: 'tutorial' }]);

    // Again: only what is missing is written.
    await ok();
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(alertsShown()).toHaveLength(1);
    expect(patches(app)).toEqual([{ content_type: 'tutorial' }, filed(DEV, CUISINE)]);
  });

  test('OK pressed again while the copy is slow writes nothing more', async () => {
    const item = anItemIn();
    const app = await correct(item, following(item));
    await changeAll();
    const free = busyCopy(app);
    const written = jest.spyOn(app.engine, 'writeItem');

    await ok();
    await ok();
    await free();

    expect(written).toHaveBeenCalledTimes(2);
    expect(patches(app)).toEqual([filed(DEV, CUISINE), { content_type: 'tutorial' }]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
  });
});

describe('Tags are chosen normalised and five at most', () => {
  const field = () => screen.getByLabelText('Ajouter un tag');
  const add = () => screen.getByRole('button', { name: 'Ajouter' });

  test('A typed tag is normalised', async () => {
    const item = anItemIn({ tag_ids: [1] });
    const app = await correct(item, serverWith({ ...item, tag_ids: [1, 2] }));
    await press(row('Tags'));

    await fireEvent.changeText(field(), 'Spring Boot');
    await press(add());
    expect(within(screen.getByTestId('chosen-tags')).getByText('spring-boot')).toBeVisible();
    await ok();
    await settle();

    expect(patches(app)).toEqual([{ tags: ['java', 'spring-boot'] }]);
    expect(fiche().getByText('spring-boot')).toBeVisible();
  });

  test('An invalid, duplicate or sixth tag is not added', async () => {
    const five = ['java', 'go', 'docker', 'linux', 'sql'];
    const item = anItemIn({ tag_ids: [1, 3, 4, 5, 6] });
    const app = await correct(item, serverWith(null), {
      ...library,
      tags: [aTag(1, 'java'), aTag(3, 'go'), aTag(4, 'docker'), aTag(5, 'linux'), aTag(6, 'sql')],
    });
    await press(row('Tags'));
    expect(
      within(screen.getByTestId('chosen-tags'))
        .getAllByRole('button')
        .map((b) => b.props.accessibilityLabel),
    ).toEqual(five.map((name) => `Retirer ${name}`).sort((a, b) => a.localeCompare(b, 'fr')));

    for (const typed of ['Java', 'c++', 'rust']) {
      await fireEvent.changeText(field(), typed);
      expect(add()).toBeDisabled();
      await press(add());
    }
    await ok();
    await settle();

    expect(within(screen.getByTestId('fiche-scroll')).getByText('sql')).toBeVisible();
    expect(patches(app)).toEqual([]);
  }, 30_000);

  test('Existing tags are filtered while typing', async () => {
    const tagged = (title: string, tagIds: number[]) => anItem({ title, tag_ids: tagIds });
    const item = anItemIn();
    const app = await openFiche(
      [item, tagged('A', [10, 30]), tagged('B', [10, 30]), tagged('C', [10]), tagged('D', [20])],
      {
        content: {
          ...library,
          tags: [aTag(10, 'kubernetes', 3), aTag(20, 'kotlin', 1), aTag(30, 'java', 2)],
        },
      },
    );
    expect(app.pathname()).toBe(`/item/${item.id}`);
    await chooseFromMenu('Corriger…');
    await press(row('Tags'));

    await fireEvent.changeText(field(), 'k');

    expect(
      within(screen.getByTestId('existing-tags'))
        .getAllByRole('button')
        .map((b) => b.props.accessibilityLabel),
    ).toEqual(['kotlin, 1 élément', 'kubernetes, 3 éléments']);
  });
});
