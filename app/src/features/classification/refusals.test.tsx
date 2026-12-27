import { onlineManager } from '@tanstack/react-query';

import { aCategory, anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  answerPrompt,
  chooseAction,
  pressAlertButton,
  settle,
  within,
} from '@/testing/renderApp';

import { shelves, row, showShelves, tagRow } from './__fixtures__/shelves';

afterEach(tearDown);

const NO_NETWORK = {
  title: 'Pas de réseau',
  message: 'Ce changement se fait sur le serveur. Réessaie une fois connecté.',
};
const lastAlert = () => alertsShown().at(-1);
const kubernetes = aCategory(7, 'Kubernetes', { status: 'proposed' });
const helm = { tags: [aTag(8, 'helm')], items: [anItem({ tag_ids: [8] })] };

describe('Without network a gesture is refused and nothing is queued', () => {
  test('Without network a gesture is refused', async () => {
    const app = await showShelves({ content: { categories: [kubernetes] } });
    app.writes.answer(writeAnswers.noAnswer());
    app.server.answer(answers.noAnswer());

    await chooseAction(row('Kubernetes'), 'Accepter');
    await settle();

    expect(lastAlert()).toMatchObject(NO_NETWORK);
    expect(within(row('Kubernetes')).getByText('Proposée')).toBeVisible();
    expect(shelves().getByText(/^Hors ligne/)).toBeVisible();

    await app.syncs({});

    expect(shelves().queryByText(/^Hors ligne/)).toBeNull();
    expect(app.engine.getState().kind).toBe('upToDate');
    expect(app.writes.requests).toHaveLength(1);
  });

  test('A gateway error is no network', async () => {
    const app = await showShelves({ content: helm });
    app.writes.answer(writeAnswers.problem(503));

    await chooseAction(tagRow('helm'), 'Renommer…');
    await answerPrompt('helm-3', 'Renommer');
    await settle();

    expect(app.writes.requests).toHaveLength(1);
    expect(lastAlert()).toMatchObject(NO_NETWORK);
  });

  test('A server that does not answer within 15 seconds is no network', async () => {
    const app = await showShelves({ content: { categories: [aCategory(9, 'Ménage')] } });
    app.writes.answer(writeAnswers.never());

    await chooseAction(row('Ménage'), 'Supprimer');
    await pressAlertButton('Supprimer');
    await settle(14_000);
    expect(app.writes.requests[0]?.aborted).toBe(false);
    expect(lastAlert()?.title).toBe('Supprimer « Ménage » ?');

    await settle(1_000);

    expect(app.writes.requests[0]?.aborted).toBe(true);
    expect(lastAlert()).toMatchObject(NO_NETWORK);
  });
});

describe('A refused gesture says why', () => {
  test('A refused token is said', async () => {
    const app = await showShelves({ content: { categories: [kubernetes] } });
    app.writes.answer(writeAnswers.problem(401));

    await chooseAction(row('Kubernetes'), 'Accepter');
    await settle();

    expect(lastAlert()).toMatchObject({
      title: 'Accès refusé',
      message: "Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli.",
    });
  });

  test('A refusal without detail gives its status', async () => {
    const app = await showShelves({ content: helm });
    app.writes.answer(writeAnswers.problem(400, 'about:blank'));

    await chooseAction(tagRow('helm'), 'Renommer…');
    await answerPrompt('helm 3', 'Renommer');
    await settle();

    expect(lastAlert()).toMatchObject({
      title: 'Hippo a refusé',
      message: 'Le serveur a refusé ce changement (HTTP 400).',
    });
  });
});

describe('One gesture at a time', () => {
  test('A second gesture while a write waits sends nothing', async () => {
    const app = await showShelves({
      content: {
        categories: [kubernetes, aCategory(8, 'Helm', { status: 'proposed' })],
      },
    });
    app.writes.answer(app.writes.hold().answer);

    await chooseAction(row('Kubernetes'), 'Accepter');
    await chooseAction(row('Helm'), 'Accepter');
    await settle();

    expect(shelves().getByText('Envoi au serveur…')).toBeVisible();
    expect(app.writes.requests).toHaveLength(1);
    expect(app.writes.requests[0]?.path).toBe('/api/categories/7');
  });
});

describe('Nothing is queued while TanStack thinks the phone is offline', () => {
  afterEach(() => onlineManager.setOnline(true));

  test('a gesture is sent anyway and ends as no network', async () => {
    const app = await showShelves({ content: { categories: [kubernetes] } });
    app.writes.answer(writeAnswers.noAnswer());
    // With TanStack's default network mode, the mutation would wait paused: a hidden queue.
    onlineManager.setOnline(false);

    await chooseAction(row('Kubernetes'), 'Accepter');
    await settle();

    expect(app.writes.requests).toHaveLength(1);
    expect(lastAlert()).toMatchObject(NO_NETWORK);
    expect(shelves().queryByText('Envoi au serveur…')).toBeNull();
  });
});
