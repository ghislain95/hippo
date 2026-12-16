import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  lastPage,
  type Item,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  actionsOf,
  chooseAction,
  inTab,
  pressTab,
  renderApp,
  settle,
  within,
  type AppOptions,
} from '@/testing/renderApp';

afterEach(tearDown);

const explore = () => inTab('explore');
const row = (name: string) => explore().getByRole('button', { name: new RegExp(`^${name}, `) });

async function showExplore(options: AppOptions) {
  const app = await renderApp(options);
  await pressTab('explore');
  return app;
}

const items = (count: number, overrides: Partial<Item>) =>
  Array.from({ length: count }, () => anItem(overrides));

describe('A row offers the gestures its state allows', () => {
  test('A proposed subcategory with items offers accept, edit and merge', async () => {
    await showExplore({
      content: {
        categories: [
          aCategory(3, 'Infra & DevOps'),
          aCategory(7, 'Kubernetes', { parent_id: 3, status: 'proposed' }),
        ],
        items: items(3, { category_id: 7 }),
      },
    });

    expect(actionsOf(row('Kubernetes'))).toEqual([
      'Accepter',
      'Modifier…',
      'Nouvelle sous-catégorie',
      'Fusionner dans…',
    ]);
  });

  test('An empty active root offers every category gesture', async () => {
    await showExplore({
      content: {
        categories: [aCategory(9, 'Ménage'), aCategory(2, 'Cuisine')],
        items: [anItem({ category_id: 2 })],
      },
    });

    expect(actionsOf(row('Ménage'))).toEqual([
      'Modifier…',
      'Nouvelle sous-catégorie',
      'Fusionner dans…',
      'Supprimer',
    ]);
  });

  test('A root with an empty subcategory offers no deletion', async () => {
    await showExplore({
      content: {
        categories: [aCategory(1, 'Dev'), aCategory(4, 'Java & Spring', { parent_id: 1 })],
      },
    });

    expect(actionsOf(row('Dev'))).toContain('Modifier…');
    expect(actionsOf(row('Dev'))).not.toContain('Supprimer');
  });

  test('A subcategory with an empty subcategory offers no deletion', async () => {
    await showExplore({
      content: {
        categories: [
          aCategory(9, 'Tech'),
          aCategory(1, 'Dev', { parent_id: 9 }),
          aCategory(2, 'Java & Spring', { parent_id: 1 }),
        ],
      },
    });

    expect(actionsOf(row('Dev'))).toContain('Modifier…');
    expect(actionsOf(row('Dev'))).not.toContain('Supprimer');
    expect(actionsOf(row('Java & Spring'))).toContain('Supprimer');
  });

  test('A lone category offers no merge', async () => {
    await showExplore({ content: { categories: [aCategory(2, 'Cuisine')] } });

    expect(actionsOf(row('Cuisine'))).toContain('Modifier…');
    expect(actionsOf(row('Cuisine'))).not.toContain('Fusionner dans…');
  });

  test('An active type offers renaming only', async () => {
    await showExplore({
      content: {
        contentTypes: [aContentType('tutorial', 'Tuto'), aContentType('recipe', 'Recette')],
      },
    });

    expect(actionsOf(row('Tuto'))).toEqual(['Renommer…']);
  });

  test('A proposed type offers accept, rename and merge', async () => {
    await showExplore({
      content: {
        contentTypes: [
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
          aContentType('tutorial', 'Tuto'),
        ],
      },
    });

    expect(actionsOf(row('Guide vidéo'))).toEqual(['Accepter', 'Renommer…', 'Fusionner dans…']);
  });

  test('A tag offers rename and merge', async () => {
    await showExplore({
      content: {
        tags: [aTag(5, 'k8s'), aTag(3, 'kubernetes')],
        items: [anItem({ tag_ids: [5] }), anItem({ tag_ids: [3] })],
      },
    });

    expect(actionsOf(explore().getByRole('button', { name: 'k8s, 1 élément' }))).toEqual([
      'Renommer…',
      'Fusionner dans…',
    ]);
  });
});

describe('A gesture writes to the server, then asks for a sync', () => {
  const kubernetes = (status: 'proposed' | 'active') =>
    aCategory(7, 'Kubernetes', {
      parent_id: 3,
      status,
      proposal_reason: 'Plusieurs éléments portent sur les conteneurs.',
    });
  const content = { categories: [aCategory(3, 'Infra & DevOps'), kubernetes('proposed')] };

  test('Accepting a proposed category writes its status, then syncs', async () => {
    const app = await showExplore({ content });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    app.server.answer(answers.page(lastPage({ categories: [kubernetes('active')] }, 'T3')));
    const syncsBefore = app.server.requests.length;

    await chooseAction(row('Kubernetes'), 'Accepter');
    expect(app.writes.requests).toEqual([
      {
        method: 'PATCH',
        path: '/api/categories/7',
        body: { status: 'active' },
        authorization: `Bearer ${TEST_TOKEN}`,
        aborted: false,
      },
    ]);
    // No sync before the server answered.
    expect(app.server.requests).toHaveLength(syncsBefore);

    held.release(writeAnswers.ok(kubernetes('active')));
    await settle();

    expect(app.server.requests).toHaveLength(syncsBefore + 1);
    expect(explore().queryByText('Proposée')).toBeNull();
    expect(app.writes.requests).toHaveLength(1);
  });

  test('Accepting a proposed type writes its status, then syncs', async () => {
    const guide = aContentType('video_guide', 'Guide vidéo', {
      status: 'proposed',
      has_template: false,
    });
    const app = await showExplore({ content: { contentTypes: [guide] } });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;

    await chooseAction(row('Guide vidéo'), 'Accepter');
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.ok({ ...guide, status: 'active' }));
    await settle();

    expect(app.writes.requests.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['PATCH', '/api/content-types/video_guide', { status: 'active' }],
    ]);
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
  });

  test('The copy is unchanged until the sync applies the change', async () => {
    const app = await showExplore({ content });
    const sync = app.server.hold();
    app.server.answer(sync.answer);
    app.writes.answer(writeAnswers.ok(kubernetes('active')));

    await chooseAction(row('Kubernetes'), 'Accepter');
    await settle();

    expect(app.writes.requests).toHaveLength(1);
    expect(within(row('Kubernetes')).getByText('Proposée')).toBeVisible();

    sync.release(answers.page(lastPage({ categories: [kubernetes('active')] }, 'T3')));
    await settle();

    expect(within(row('Kubernetes')).queryByText('Proposée')).toBeNull();
  });
});
