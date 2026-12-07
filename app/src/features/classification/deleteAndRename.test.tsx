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

import { explore, row, sent, showExplore, tagRow } from './__fixtures__/explore';

afterEach(tearDown);

const lastAlert = () => alertsShown().at(-1);
const menage = { categories: [aCategory(9, 'Ménage')] };

describe('An empty category is deleted after a confirmation', () => {
  test('A confirmed deletion is sent, then syncs', async () => {
    const app = await showExplore({ content: menage });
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
    const app = await showExplore({ content: menage });

    await chooseAction(row('Ménage'), 'Supprimer');
    await pressAlertButton('Annuler');
    await settle();

    expect(app.writes.requests).toHaveLength(0);
  });

  test('A category the server finds not empty is not deleted', async () => {
    const detail = 'Seule une catégorie sans élément ni sous-catégorie peut être supprimée.';
    const app = await showExplore({ content: menage });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:category-not-empty', detail));

    await chooseAction(row('Ménage'), 'Supprimer');
    await pressAlertButton('Supprimer');
    await settle();

    expect(lastAlert()).toMatchObject({ title: 'Hippo a refusé', message: detail });
    expect(row('Ménage')).toBeVisible();
  });
});

describe('A gesture writes to the server, then asks for a sync', () => {
  test('A refused write also asks for a sync', async () => {
    const app = await showExplore({ content: menage });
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

describe('A type or a tag is renamed in a native prompt', () => {
  test('A tag is renamed and shown as the server kept it', async () => {
    const item = anItem({ tag_ids: [8] });
    const app = await showExplore({ content: { tags: [aTag(8, 'helm')], items: [item] } });
    app.writes.answer(writeAnswers.ok({ id: 8, name: 'kubernetes-helm', item_count: 1 }));
    app.server.answer(answers.page(lastPage({ tags: [aTag(8, 'kubernetes-helm')] }, 'T3')));

    await chooseAction(tagRow('helm'), 'Renommer…');
    expect(promptsShown().at(-1)).toMatchObject({
      title: 'Renommer le tag',
      message: 'Minuscules, sans accent ; les espaces deviennent des tirets.',
      defaultValue: 'helm',
    });
    await answerPrompt('Kubernetes Helm', 'Renommer');
    expect(explore().queryByText('Kubernetes Helm')).toBeNull();
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/tags/8', { name: 'Kubernetes Helm' }]]);
    expect(tagRow('kubernetes-helm')).toBeVisible();
    expect(explore().queryByText('Kubernetes Helm')).toBeNull();
    expect(explore().queryByText('helm')).toBeNull();
  });

  test('A taken tag name points to merging', async () => {
    const app = await showExplore({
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
    const app = await showExplore({
      content: {
        contentTypes: [aContentType('tutorial', 'Tuto')],
        tags: [aTag(8, 'helm')],
        items: [anItem({ tag_ids: [8] })],
      },
    });

    await chooseAction(row('Tuto'), 'Renommer…');
    expect(promptsShown().at(-1)).toMatchObject({
      title: 'Renommer le type',
      message: undefined,
      defaultValue: 'Tuto',
    });
    await answerPrompt(' Tuto ', 'Renommer');
    await chooseAction(tagRow('helm'), 'Renommer…');
    await answerPrompt('   ', 'Renommer');
    await settle();

    expect(app.writes.requests).toHaveLength(0);
    expect(alertsShown()).toEqual([]);
  });

  test('A type is renamed with the name typed', async () => {
    const app = await showExplore({
      content: {
        contentTypes: [
          aContentType('video_guide', 'Guide vidéo', { status: 'proposed', has_template: false }),
        ],
      },
    });
    app.writes.answer(writeAnswers.ok(aContentType('video_guide', 'Vidéo pas à pas')));

    await chooseAction(row('Guide vidéo'), 'Renommer…');
    await answerPrompt('Vidéo pas à pas', 'Renommer');
    await settle();

    expect(promptsShown().at(-1)?.message).toBe("Proposé par l'IA. Renommer l'accepte.");
    expect(sent(app)).toEqual([
      ['PATCH', '/api/content-types/video_guide', { name: 'Vidéo pas à pas' }],
    ]);
  });

  test('A type name too long is refused before sending', async () => {
    const app = await showExplore({
      content: { contentTypes: [aContentType('tutorial', 'Tuto')] },
    });

    await chooseAction(row('Tuto'), 'Renommer…');
    await answerPrompt('T'.repeat(41), 'Renommer');
    await settle();

    expect(lastAlert()?.title).toBe("Le nom d'un type a 40 caractères au plus.");
    expect(app.writes.requests).toHaveLength(0);
  });
});
