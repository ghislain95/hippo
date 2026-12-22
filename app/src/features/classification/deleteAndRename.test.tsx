import {
  aCategory,
  aContentType,
  anItem,
  aTag,
  lastPage,
} from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  answerPrompt,
  chooseAction,
  pressAlertButton,
  promptsShown,
  settle,
} from '@/testing/renderApp';

import { shelves, row, sent, showShelves, tagRow } from './__fixtures__/shelves';

afterEach(tearDown);

const lastAlert = () => alertsShown().at(-1);
const menage = { categories: [aCategory(9, 'Ménage')] };
const podcast = {
  contentTypes: [aContentType('podcast', 'Podcast', { has_template: false })],
};

describe('An empty category is deleted after a confirmation', () => {
  test('A confirmed deletion is sent, then syncs', async () => {
    const app = await showShelves({ content: menage });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;

    await chooseAction(row('Ménage'), 'Supprimer');
    expect(lastAlert()).toEqual({
      title: 'Supprimer « Ménage » ?',
      message: "Elle est vide. La suppression ne s'annule pas.",
      buttons: [
        expect.objectContaining({ text: 'Annuler', style: 'cancel' }),
        expect.objectContaining({ text: 'Supprimer', style: 'destructive' }),
      ],
    });
    expect(app.writes.requests).toHaveLength(0);
    await pressAlertButton('Supprimer');
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.noContent());
    await settle();

    expect(sent(app)).toEqual([['DELETE', '/api/categories/9', null]]);
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
  });

  test('a cancelled deletion sends nothing', async () => {
    const app = await showShelves({ content: menage });

    await chooseAction(row('Ménage'), 'Supprimer');
    await pressAlertButton('Annuler');
    await settle();

    expect(app.writes.requests).toHaveLength(0);
  });

  test('A category the server finds not empty is not deleted', async () => {
    const detail = 'Seule une catégorie sans élément ni sous-catégorie peut être supprimée.';
    const app = await showShelves({ content: menage });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:category-not-empty', detail));

    await chooseAction(row('Ménage'), 'Supprimer');
    await pressAlertButton('Supprimer');
    await settle();

    expect(lastAlert()).toMatchObject({ title: 'Hippo a refusé', message: detail });
    expect(row('Ménage')).toBeVisible();
  });
});

describe('An empty type is deleted after a confirmation', () => {
  test('A confirmed deletion of a type is sent, then syncs', async () => {
    const app = await showShelves({ content: podcast });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;

    await chooseAction(row('Podcast'), 'Supprimer');
    expect(lastAlert()).toEqual({
      title: 'Supprimer le type « Podcast » ?',
      message: "Il est vide. La suppression ne s'annule pas.",
      buttons: [
        expect.objectContaining({ text: 'Annuler', style: 'cancel' }),
        expect.objectContaining({ text: 'Supprimer', style: 'destructive' }),
      ],
    });
    expect(app.writes.requests).toHaveLength(0);
    await pressAlertButton('Supprimer');
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.noContent());
    await settle();

    expect(sent(app)).toEqual([['DELETE', '/api/content-types/podcast', null]]);
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
  });

  test('a cancelled deletion of a type sends nothing', async () => {
    const app = await showShelves({ content: podcast });

    await chooseAction(row('Podcast'), 'Supprimer');
    await pressAlertButton('Annuler');
    await settle();

    expect(app.writes.requests).toHaveLength(0);
  });

  test('A type the server finds not empty is not deleted', async () => {
    const detail =
      'Seul un type sans élément peut être supprimé. Fusionne-le dans un autre pour le vider.';
    const app = await showShelves({ content: podcast });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:type-not-empty', detail));

    await chooseAction(row('Podcast'), 'Supprimer');
    await pressAlertButton('Supprimer');
    await settle();

    expect(lastAlert()).toMatchObject({ title: 'Hippo a refusé', message: detail });
    expect(row('Podcast')).toBeVisible();
  });
});

describe('A gesture writes to the server, then asks for a sync', () => {
  test('A refused write also asks for a sync', async () => {
    const app = await showShelves({ content: menage });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;

    await chooseAction(row('Ménage'), 'Supprimer');
    await pressAlertButton('Supprimer');
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.problem(409, 'urn:hippo:problem:category-not-empty'));
    await settle();

    expect(app.server.requests).toHaveLength(syncsBefore + 1);
  });
});

describe('A tag is renamed in a native prompt', () => {
  test('A tag is renamed and shown as the server kept it', async () => {
    const item = anItem({ tag_ids: [8] });
    const app = await showShelves({ content: { tags: [aTag(8, 'helm')], items: [item] } });
    app.writes.answer(writeAnswers.ok({ id: 8, name: 'kubernetes-helm', item_count: 1 }));
    app.server.answer(answers.page(lastPage({ tags: [aTag(8, 'kubernetes-helm')] }, 'T3')));

    await chooseAction(tagRow('helm'), 'Renommer…');
    expect(promptsShown().at(-1)).toMatchObject({
      title: 'Renommer le tag',
      message: 'Minuscules, sans accent ; les espaces deviennent des tirets.',
      defaultValue: 'helm',
    });
    await answerPrompt('Kubernetes Helm', 'Renommer');
    expect(shelves().queryByText('Kubernetes Helm')).toBeNull();
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/tags/8', { name: 'Kubernetes Helm' }]]);
    expect(tagRow('kubernetes-helm')).toBeVisible();
    expect(shelves().queryByText('Kubernetes Helm')).toBeNull();
    expect(shelves().queryByText('helm')).toBeNull();
  });

  test('A taken tag name points to merging', async () => {
    const app = await showShelves({
      content: {
        tags: [aTag(5, 'k8s'), aTag(3, 'kubernetes')],
        items: [anItem({ tag_ids: [5, 3] })],
      },
    });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken', 'Pris.'));

    await chooseAction(tagRow('k8s'), 'Renommer…');
    await answerPrompt('kubernetes', 'Renommer');
    await settle();

    expect(lastAlert()?.title).toBe('Ce tag existe déjà. Pour réunir les deux, fusionne-les.');
  });

  test('An unchanged or blank name sends nothing', async () => {
    const app = await showShelves({
      content: { tags: [aTag(8, 'helm')], items: [anItem({ tag_ids: [8] })] },
    });

    await chooseAction(tagRow('helm'), 'Renommer…');
    await answerPrompt('helm', 'Renommer');
    await chooseAction(tagRow('helm'), 'Renommer…');
    await answerPrompt('   ', 'Renommer');
    await settle();

    expect(promptsShown()).toHaveLength(2);
    expect(app.writes.requests).toHaveLength(0);
    expect(alertsShown()).toEqual([]);
  });
});
