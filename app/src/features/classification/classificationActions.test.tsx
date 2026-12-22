import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  lastPage,
} from '@/features/offline/__fixtures__/builders';
import { answers, TEST_TOKEN } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { actionsOf, chooseAction, settle, unfoldAll, within } from '@/testing/renderApp';

import { items, row, shelves, showShelves } from './__fixtures__/shelves';

afterEach(tearDown);

describe('A row offers the gestures of its kind and state', () => {
  test('A proposed subcategory with items offers accept, edit and merge', async () => {
    await showShelves({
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
      'Déplacer vers…',
      'Nouvelle sous-catégorie',
      'Fusionner dans…',
    ]);
  });

  test('An empty active root offers every category gesture', async () => {
    await showShelves({
      content: {
        categories: [aCategory(9, 'Ménage'), aCategory(2, 'Cuisine')],
        items: [anItem({ category_id: 2 })],
      },
    });

    expect(actionsOf(row('Ménage'))).toEqual([
      'Modifier…',
      'Déplacer vers…',
      'Nouvelle sous-catégorie',
      'Fusionner dans…',
      'Supprimer',
    ]);
  });

  test('A root with an empty subcategory offers no deletion', async () => {
    await showShelves({
      content: {
        categories: [aCategory(1, 'Dev'), aCategory(4, 'Java & Spring', { parent_id: 1 })],
      },
    });

    expect(actionsOf(row('Dev'))).toContain('Modifier…');
    expect(actionsOf(row('Dev'))).not.toContain('Supprimer');
  });

  test('A subcategory with an empty subcategory offers no deletion', async () => {
    await showShelves({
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
    await showShelves({ content: { categories: [aCategory(2, 'Cuisine')] } });

    expect(actionsOf(row('Cuisine'))).toContain('Modifier…');
    expect(actionsOf(row('Cuisine'))).not.toContain('Fusionner dans…');
  });

  test('A lone root offers no move', async () => {
    const cuisine = aCategory(2, 'Cuisine');
    const app = await showShelves({ content: { categories: [cuisine] } });
    expect(actionsOf(row('Cuisine'))).toContain('Modifier…');
    expect(actionsOf(row('Cuisine'))).not.toContain('Déplacer vers…');

    await app.syncs({ categories: [aCategory(3, 'Desserts', { parent_id: 2 })] });
    await unfoldAll();

    expect(actionsOf(row('Cuisine'))).not.toContain('Déplacer vers…');
    expect(actionsOf(row('Desserts'))).toContain('Déplacer vers…');
  });

  test('A type with its own template offers its edition only', async () => {
    await showShelves({
      content: {
        contentTypes: [aContentType('tutorial', 'Tuto'), aContentType('recipe', 'Recette')],
      },
    });

    expect(actionsOf(row('Tuto'))).toEqual(['Modifier…']);
  });

  test('A proposed type offers accept, edit and merge', async () => {
    await showShelves({
      content: {
        contentTypes: [
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
          aContentType('tutorial', 'Tuto'),
        ],
        items: [anItem({ content_type: 'video_guide' })],
      },
    });

    expect(actionsOf(row('Guide vidéo'))).toEqual(['Accepter', 'Modifier…', 'Fusionner dans…']);
  });

  test('An empty created type offers its deletion', async () => {
    const app = await showShelves({
      content: {
        contentTypes: [
          aContentType('podcast', 'Podcast', { has_template: false }),
          aContentType('tutorial', 'Tuto'),
        ],
      },
    });
    expect(actionsOf(row('Podcast'))).toEqual(['Modifier…', 'Fusionner dans…', 'Supprimer']);

    await app.syncs({ items: [anItem({ content_type: 'podcast' })] });

    expect(actionsOf(row('Podcast'))).toEqual(['Modifier…', 'Fusionner dans…']);
  });

  test('A tag offers rename and merge', async () => {
    await showShelves({
      content: {
        tags: [aTag(5, 'k8s'), aTag(3, 'kubernetes')],
        items: [anItem({ tag_ids: [5] }), anItem({ tag_ids: [3] })],
      },
    });

    expect(actionsOf(shelves().getByRole('button', { name: 'k8s, 1 élément' }))).toEqual([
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
    const app = await showShelves({ content });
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
    expect(shelves().queryByText('Proposée')).toBeNull();
    expect(app.writes.requests).toHaveLength(1);
  });

  test('Accepting a proposed type writes its status, then syncs', async () => {
    const guide = aContentType('video_guide', 'Guide vidéo', {
      status: 'proposed',
      has_template: false,
    });
    const app = await showShelves({ content: { contentTypes: [guide] } });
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
    const app = await showShelves({ content });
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
