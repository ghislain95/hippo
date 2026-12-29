// The fiche's menu and actions (item-fiche design D13, D14): the writes of RG-102 shown at once,
// the reanalyses and the deletion with the network only, their confirmations and refusals. On the
// app's real routes; `FicheMenu` drawn as plain buttons by `renderApp`.
import { fireEvent, screen } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  changePassages,
  genericExample,
  openFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { anItem, aPassage, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { readingServer } from '@/testing/readingServer';
import {
  alertsShown,
  chooseFromMenu,
  ficheMenu,
  goBack,
  inTab,
  layOutFiche,
  listedTitles,
  press,
  pressAlertButton,
  renderApp,
  scrollFiche,
  settle,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

const fiche = () => within(screen.getByTestId('fiche-scroll'));

const requestsTo = (app: App, method: string, suffix: string) =>
  app.writes.requests.filter((r) => r.method === method && r.path.endsWith(suffix));

const progressBodies = (app: App) => requestsTo(app, 'PUT', '/progress').map((r) => r.body);

const card = (title: string) =>
  inTab('library').getByRole('button', { name: new RegExp(`^${title}, `) });

/** A read item with a fiche: opening it records nothing. */
const readItem = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Conférence Go',
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
    ...overrides,
  });

/** An item whose fiche was left at `progress`, before its end. */
const leftAt = (progress: number, overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Conférence Go',
    read_status: 'in_progress',
    read_progress: progress,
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

/** The sync at the launch gets no answer: the sync state is offline; the writes have no network. */
const offline: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

const syncsOf = (app: App) => app.server.requests.length;

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The pin is set and removed from the fiche', () => {
  test('Épingler pins the item at once', async () => {
    const item = readItem();
    const app = await openFiche([item], serverWith({ ...item, is_pinned: true }));
    expect(fiche().queryByText('Épinglé')).toBeNull();

    await chooseFromMenu('Épingler');

    expect(fiche().getByText('Épinglé')).toBeVisible();
    await settle();
    expect(requestsTo(app, 'PATCH', `/api/items/${item.id}`).map((r) => r.body)).toEqual([
      { is_pinned: true },
    ]);
    expect(ficheMenu().getByRole('button', { name: 'Ne plus épingler' })).toBeVisible();
    expect(screen.getByTestId('fiche-pin-button').props.accessibilityLabel).toBe(
      'Ne plus épingler',
    );
  });
});

describe('The pin is set and removed from the fiche, by the button of the bar', () => {
  test('the pin button of the bar pins and unpins the item', async () => {
    const item = readItem();
    let pinnedOnServer = false;
    const app = await openFiche([item], {
      server: (server) => {
        server.answer(answers.page(lastPage({}, 'T2')));
        server.fallback = () =>
          answers.page(lastPage({ items: [{ ...item, is_pinned: pinnedOnServer }] }, 'T3'));
      },
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok(item);
      },
    });
    const pinButton = () => screen.getByTestId('fiche-pin-button');
    expect(pinButton().props.accessibilityLabel).toBe('Épingler');

    pinnedOnServer = true;
    await press(pinButton());
    await settle();
    expect(fiche().getByText('Épinglé')).toBeVisible();
    expect(pinButton().props.accessibilityLabel).toBe('Ne plus épingler');

    pinnedOnServer = false;
    await press(pinButton());
    await settle();

    expect(requestsTo(app, 'PATCH', `/api/items/${item.id}`).map((r) => r.body)).toEqual([
      { is_pinned: true },
      { is_pinned: false },
    ]);
    expect(fiche().queryByText('Épinglé')).toBeNull();
    expect(pinButton().props.accessibilityLabel).toBe('Épingler');
  });
});

describe('The read status can be forced from the menu', () => {
  test('Marquer comme lu reads the item', async () => {
    const held = readingServer(leftAt(0.4));
    const app = await openFiche([held.item()], held.options);

    await chooseFromMenu('Marquer comme non lu');
    await settle();
    expect(fiche().queryByText('Lu ✓')).toBeNull();
    await chooseFromMenu('Marquer comme lu');
    await settle();

    expect(progressBodies(app).at(-1)).toEqual({ read_status: 'read' });
    expect(fiche().getByText('Lu ✓')).toBeVisible();
  });

  test('A fiche opened by mistake goes back to À lire', async () => {
    const held = readingServer(anAnalysedItem(genericExample(), { title: 'Conférence Go' }));
    const app = await renderApp({ content: { items: [held.item()] }, ...held.options });
    const inToRead = () => inTab('today').queryByRole('button', { name: /^Conférence Go, / });
    await press(inToRead()!);
    await layOutFiche({ templateBottom: 3_000 });
    await settle();

    await chooseFromMenu('Marquer comme non lu');
    await goBack();
    await settle();

    expect(inToRead()).toBeVisible();
    expect(progressBodies(app)).toEqual([{ read_progress: 0 }, { read_status: 'to_read' }]);
  });

  test('Ne plus reprendre is in the menu of a fiche left in the middle', async () => {
    const stopResuming = () => ficheMenu().queryByRole('button', { name: 'Ne plus reprendre' });
    const held = readingServer(leftAt(0.4), leftAt(0, { title: 'Les marées' }));
    const app = await openFiche([held.item()], held.options);

    await chooseFromMenu('Ne plus reprendre');
    await settle();

    expect(progressBodies(app)).toEqual([{ read_status: 'read' }]);
    expect(fiche().getByText('Lu ✓')).toBeVisible();
    expect(stopResuming()).toBeNull();
    // The fiche shows it: no message, as for its neighbours.
    expect(screen.queryByTestId('toast')).toBeNull();

    await goBack();
    await press(card('Les marées'));
    expect(ficheMenu().getByRole('button', { name: 'Marquer comme non lu' })).toBeVisible();
    expect(stopResuming()).toBeNull();
  });

  test('a fiche no longer to resume, read further before it is left, does not come back', async () => {
    const held = readingServer(leftAt(0.4));
    const app = await openFiche([held.item()], held.options);
    await layOutFiche({ templateBottom: 3_000 });

    await chooseFromMenu('Ne plus reprendre');
    await scrollFiche(0.6 * 2_200);
    await goBack();
    await settle();

    expect(held.item()).toMatchObject({ read_status: 'read', read_progress: 0.6 });
    expect(app.writes.requests).not.toHaveLength(0);
    expect(card('Conférence Go').props.accessibilityLabel).toMatch(/, lu$/);
  });

  test('Marquer comme non lu stops the recording until the fiche is opened again', async () => {
    const item = readItem();
    const app = await openFiche(
      [item],
      serverWith({ ...item, read_status: 'to_read', read_progress: 0, read_at: null }),
    );
    await layOutFiche({ templateBottom: 3_000 });

    await chooseFromMenu('Marquer comme non lu');
    await scrollFiche(0.5 * 2_200);
    await settle(5_000);
    await goBack();
    await settle();
    expect(progressBodies(app)).toEqual([{ read_status: 'to_read' }]);

    await press(card('Conférence Go'));
    await settle();
    expect(progressBodies(app)).toEqual([{ read_status: 'to_read' }, { read_progress: 0 }]);
  });

  test('An item without fiche changes its status only by the gesture', async () => {
    const item = anItem({ title: 'Sans fiche', status: 'extracted' });
    const app = await openFiche(
      [item],
      serverWith({
        ...item,
        read_status: 'read',
        read_progress: 1,
        read_at: '2026-12-03T09:00:00Z',
      }),
    );

    await chooseFromMenu('Marquer comme lu');
    await goBack();
    await settle();

    expect(progressBodies(app)).toEqual([{ read_status: 'read' }]);
    expect(card('Sans fiche').props.accessibilityLabel).toMatch(/, lu$/);
  });
});

describe('Offline the fiche says what waits and what needs the network', () => {
  test('Offline the pending writes are counted', async () => {
    const app = await openFiche([readItem()], offline);
    expect(fiche().queryByText(/modifications? en attente/)).toBeNull();

    await chooseFromMenu('Épingler');
    await chooseFromMenu('Annoter');
    await fireEvent.changeText(screen.getByLabelText('Annotations'), 'À relire.');
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();

    expect(fiche().getByText('Épinglé')).toBeVisible();
    expect(fiche().getByText('Hors ligne · 2 modifications en attente')).toBeVisible();
    expect(app.writes.requests).toEqual([]);
  });

  test('Offline the network actions are greyed', async () => {
    await openFiche([readItem()], offline);

    for (const title of ['Réanalyser cette nuit', 'Réanalyser maintenant', 'Supprimer']) {
      const action = ficheMenu().getByRole('button', { name: title });
      expect(action).toBeDisabled();
      expect(within(action).getByText('Disponible avec le réseau')).toBeVisible();
    }
    for (const title of ['Épingler', 'Annoter', 'Marquer comme non lu', 'Corriger…']) {
      expect(ficheMenu().getByRole('button', { name: title })).toBeEnabled();
    }
  });
});

describe('A reanalysis is asked from the menu, its price said', () => {
  test('Réanalyser cette nuit queues the item without confirmation', async () => {
    const item = readItem();
    const app = await openFiche([item], serverWith({ ...item, status: 'extracted' }));

    await chooseFromMenu('Réanalyser cette nuit');
    await settle();

    expect(requestsTo(app, 'POST', `/api/items/${item.id}/retry`)).toHaveLength(1);
    expect(alertsShown()).toEqual([]);
    expect(fiche().getByText('Réanalyse prévue cette nuit')).toBeVisible();
  });

  test('Réanalyser maintenant asks first and says the price', async () => {
    const app = await openFiche([readItem()], serverWith(null));

    await chooseFromMenu('Réanalyser maintenant');
    expect(alertsShown()).toEqual([
      expect.objectContaining({
        title: 'Réanalyser maintenant ?',
        message:
          "L'analyse part tout de suite, au plein tarif, environ deux fois le prix de la nuit. La fiche sera remplacée et la lecture reprendra au début. Tes corrections et annotations sont gardées.",
      }),
    ]);
    // Not a deletion: its verb is not red.
    expect(alertsShown()[0]?.buttons.map((b) => [b.text, b.style])).toEqual([
      ['Annuler', 'cancel'],
      ['Réanalyser', 'default'],
    ]);
    await pressAlertButton('Annuler');
    await settle();

    expect(app.writes.requests).toEqual([]);
  });

  test('A confirmed analysis is sent once and followed by a sync', async () => {
    const item = readItem();
    const app = await openFiche([item], serverWith(null));
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
    expect(fiche().getByText('Analyse en cours…')).toBeVisible();
    const syncsWhileHeld = syncsOf(app);
    await settle(1_000);
    expect(syncsOf(app)).toBe(syncsWhileHeld);

    held.release(writeAnswers.ok({ ...item, analyzed_at: '2026-12-03T09:00:00Z' }));
    await settle();

    expect(requestsTo(app, 'POST', `/api/items/${item.id}/analyze`)).toHaveLength(1);
    expect(syncsOf(app)).toBeGreaterThan(syncsWhileHeld);
    expect(fiche().queryByText('Analyse en cours…')).toBeNull();
    expect(alertsShown().map((a) => a.title)).toEqual(['Réanalyser maintenant ?']);
  });

  test('A refused analysis is said', async () => {
    const app = await openFiche([readItem()], serverWith(null));
    app.writes.answer(
      writeAnswers.problem(409, 'urn:hippo:problem:analysis-busy', 'Busy.'),
      writeAnswers.problem(409, 'urn:hippo:problem:budget-exceeded', 'Budget.'),
      writeAnswers.problem(503, 'urn:hippo:problem:analysis-unavailable', 'Down.'),
    );

    for (let i = 0; i < 3; i++) {
      await chooseFromMenu('Réanalyser maintenant');
      await pressAlertButton('Réanalyser');
      await settle();
    }

    expect(
      alertsShown()
        .map((a) => a.title)
        .filter((title) => title !== 'Réanalyser maintenant ?'),
    ).toEqual([
      'Une analyse est déjà en cours, réessaie plus tard.',
      'Budget du mois atteint.',
      "Service d'analyse indisponible, rien n'a changé.",
    ]);
  });

  test('An analysis without answer is never sent again', async () => {
    const item = readItem();
    const app = await openFiche([item], serverWith(null));
    app.writes.answer(writeAnswers.never());
    const syncsBefore = syncsOf(app);

    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
    // The server waits 7 minutes (reel-images D8): the app waits 7 min 30.
    await settle(449_000);
    expect(requestsTo(app, 'POST', `/api/items/${item.id}/analyze`)[0]?.aborted).toBe(false);
    expect(alertsShown().map((a) => a.title)).not.toContain('Pas de réponse du serveur');
    await settle(1_000);
    await settle(60_000);

    const analyses = requestsTo(app, 'POST', `/api/items/${item.id}/analyze`);
    expect(analyses).toHaveLength(1);
    expect(analyses[0]?.aborted).toBe(true);
    expect(alertsShown().at(-1)).toEqual(
      expect.objectContaining({
        title: 'Pas de réponse du serveur',
        message:
          "L'analyse a peut-être eu lieu : la fiche se mettra à jour à la prochaine synchronisation.",
      }),
    );
    expect(syncsOf(app)).toBeGreaterThan(syncsBefore);
  });
});

describe('The menu offers an analysis only where the server accepts one', () => {
  test('A private item offers no reanalysis', async () => {
    const app = await openFiche([readItem({ is_private: true })], serverWith(null));

    expect(ficheMenu().queryByRole('button', { name: 'Réanalyser cette nuit' })).toBeNull();
    expect(ficheMenu().queryByRole('button', { name: 'Réanalyser maintenant' })).toBeNull();
    await settle();
    expect(app.writes.requests.filter((r) => /\/(analyze|retry)$/.test(r.path))).toEqual([]);
  });

  test('An item already on its way offers no reanalysis', async () => {
    const items = [
      anItem({ title: 'En file', status: 'queued' }),
      anItem({ title: 'Dans le batch', status: 'submitted' }),
      readItem({ title: 'Réanalyse prévue', status: 'extracted' }),
    ];
    for (const item of items) {
      await openFiche([item], serverWith(null));
      expect(ficheMenu().queryByRole('button', { name: 'Réanalyser cette nuit' })).toBeNull();
      expect(ficheMenu().queryByRole('button', { name: 'Réanalyser maintenant' })).toBeNull();
    }
  });
});

describe('A failed item can be queued again or analysed now', () => {
  const failed = (overrides: Partial<Item> = {}) =>
    anItem({ title: 'En échec', status: 'failed', last_error: 'request_errored', ...overrides });

  test('Relancer cette nuit queues the item without confirmation', async () => {
    const item = failed();
    const app = await openFiche([item], serverWith(null));
    const held = app.writes.hold();
    app.writes.answer(held.answer);

    await press(fiche().getByRole('button', { name: 'Relancer cette nuit' }));
    const syncsWhileHeld = syncsOf(app);
    await settle(1_000);
    expect(syncsOf(app)).toBe(syncsWhileHeld);
    held.release(writeAnswers.ok({ ...item, status: 'queued' }));
    await settle();

    expect(requestsTo(app, 'POST', `/api/items/${item.id}/retry`)).toHaveLength(1);
    expect(alertsShown()).toEqual([]);
    expect(syncsOf(app)).toBeGreaterThan(syncsWhileHeld);
  });

  test('A private failed item offers neither', async () => {
    const app = await openFiche([failed({ is_private: true })], serverWith(null));

    expect(fiche().getByText("Privé · jamais envoyé à l'IA")).toBeVisible();
    expect(fiche().queryByRole('button', { name: 'Relancer cette nuit' })).toBeNull();
    expect(fiche().queryByRole('button', { name: 'Analyser maintenant · plein tarif' })).toBeNull();
    await settle();
    expect(app.writes.requests).toEqual([]);
  });

  test('A failed item is told of a fiche replaced only when it has one', async () => {
    const replaced = /La fiche sera remplacée/;
    for (const item of [failed(), readItem({ status: 'failed', last_error: 'too_long' })]) {
      await openFiche([item], serverWith(null));

      await press(fiche().getByRole('button', { name: 'Analyser maintenant · plein tarif' }));

      const [alert] = alertsShown();
      const withFiche = item.fiche !== undefined;
      expect(alert?.title).toBe(withFiche ? 'Réanalyser maintenant ?' : 'Analyser maintenant ?');
      expect(replaced.test(alert?.message ?? '')).toBe(withFiche);
    }
  });

  test("Offline the failed item's buttons wait for the network", async () => {
    const app = await openFiche([failed()], offline);
    app.writes.networkOff = false;

    for (const title of ['Relancer cette nuit', 'Analyser maintenant · plein tarif']) {
      const button = fiche().getByRole('button', { name: title });
      expect(button).toBeDisabled();
      await press(button);
    }
    expect(fiche().getAllByText('Disponible avec le réseau')).toHaveLength(2);
    expect(alertsShown()).toEqual([]);
    expect(app.writes.requests).toEqual([]);
  });
});

describe('An item waiting for the night can be analysed now', () => {
  const ANALYZE = 'Analyser maintenant · plein tarif';
  const waiting = () =>
    anItem({ title: 'Conférence Go', status: 'extracted', content_ok: null, analyzed_at: null });

  test('A waiting item is analysed at once', async () => {
    const item = waiting();
    const analysed = { ...readItem(), id: item.id };
    const app = await openFiche([item], serverWith(analysed));
    expect(fiche().getByText('Fiche prévue cette nuit')).toBeVisible();

    await press(fiche().getByRole('button', { name: ANALYZE }));
    // Nothing is replaced: it has no fiche yet.
    expect(alertsShown()).toEqual([
      expect.objectContaining({
        title: 'Analyser maintenant ?',
        message:
          "L'analyse part tout de suite, au plein tarif, environ deux fois le prix de la nuit.",
      }),
    ]);
    expect(app.writes.requests).toEqual([]);
    await pressAlertButton('Analyser');
    await settle();

    expect(requestsTo(app, 'POST', `/api/items/${item.id}/analyze`)).toHaveLength(1);
    expect(screen.getByTestId('fiche-template')).toBeVisible();
    expect(fiche().queryByRole('button', { name: ANALYZE })).toBeNull();
  });

  test('Offline a waiting item cannot be analysed', async () => {
    const app = await openFiche([waiting()], offline);

    const button = fiche().getByRole('button', { name: ANALYZE });
    expect(button).toBeDisabled();
    expect(fiche().getByText('Disponible avec le réseau')).toBeVisible();
    await press(button);
    expect(alertsShown()).toEqual([]);
    expect(app.writes.requests).toEqual([]);
  });
});

describe('An item is deleted after a confirmation, with the network', () => {
  test('A confirmed deletion removes the item at once', async () => {
    const item = readItem();
    const app = await openFiche([item, anItem({ title: 'Une autre' })], serverWith(null));
    app.writes.answer(writeAnswers.noContent());
    const held = app.server.hold();
    app.server.answer(held.answer);

    await chooseFromMenu('Supprimer');
    expect(alertsShown().at(-1)).toEqual(
      expect.objectContaining({
        title: 'Supprimer cet élément ?',
        message: 'La fiche, le contenu extrait et les images sont supprimés pour de bon.',
      }),
    );
    expect(
      alertsShown()
        .at(-1)
        ?.buttons.map((b) => [b.text, b.style]),
    ).toEqual([
      ['Annuler', 'cancel'],
      ['Supprimer', 'destructive'],
    ]);
    await pressAlertButton('Supprimer');
    await settle();

    expect(requestsTo(app, 'DELETE', `/api/items/${item.id}`)).toHaveLength(1);
    expect(app.pathname()).toBe('/list');
    expect(listedTitles()).toEqual(['Une autre']);
    held.release(answers.page(lastPage({}, 'T4')));
    await settle();
    expect(progressBodies(app)).toEqual([]);
  });

  test('Annuler keeps the item', async () => {
    const item = readItem();
    const app = await openFiche([item], serverWith(null));

    await chooseFromMenu('Supprimer');
    await pressAlertButton('Annuler');
    await settle();

    expect(app.writes.requests).toEqual([]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByRole('header', { name: item.title })).toBeVisible();
  });

  test('A deletion without answer is said and changes nothing', async () => {
    const item = readItem();
    const app = await openFiche([item], serverWith(null));
    app.writes.answer(writeAnswers.noAnswer());

    await chooseFromMenu('Supprimer');
    await pressAlertButton('Supprimer');
    await settle();

    expect(alertsShown().at(-1)?.title).toBe(
      'Suppression impossible : serveur injoignable. Réessaie avec le réseau.',
    );
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByRole('header', { name: item.title })).toBeVisible();
  });
});

describe('Deleting, analysing and queuing again are never queued', () => {
  test('A network action without answer is not queued', async () => {
    const item = anItem({ title: 'En échec', status: 'failed', last_error: 'too_long' });
    const app = await openFiche([item], serverWith(null));
    app.writes.answer(writeAnswers.noAnswer(), writeAnswers.noAnswer(), writeAnswers.noAnswer());

    await press(fiche().getByRole('button', { name: 'Relancer cette nuit' }));
    await press(fiche().getByRole('button', { name: 'Analyser maintenant · plein tarif' }));
    await pressAlertButton('Analyser');
    await chooseFromMenu('Supprimer');
    await pressAlertButton('Supprimer');
    await settle();
    await app.syncs({});
    await settle();

    expect(app.writes.requests.map((r) => `${r.method} ${r.path}`)).toEqual([
      `POST /api/items/${item.id}/retry`,
      `POST /api/items/${item.id}/analyze`,
      `DELETE /api/items/${item.id}`,
    ]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test("A deleted item's pending writes are dropped", async () => {
    const item = readItem();
    const app = await openFiche([item], serverWith(null));
    app.writes.networkOff = true;
    await chooseFromMenu('Épingler');
    expect(await app.queue.pending()).toHaveLength(1);
    app.writes.networkOff = false;
    app.writes.answer(writeAnswers.noContent());

    await chooseFromMenu('Supprimer');
    await pressAlertButton('Supprimer');
    await settle();

    expect(await app.queue.pending()).toEqual([]);
    expect(app.writes.requests.map((r) => r.method)).toEqual(['DELETE']);
  });

  test('An analysis waits for the passages', async () => {
    const example = genericExample();
    const item = anAnalysedItem(example, { title: 'Conférence Go' });
    const app = await openFiche([item], serverWith(null));
    app.writes.networkOff = true;
    const changed = aPassage(item, { path: 'summary', text: example.summary }, 'Mon résumé.');
    await changePassages(app, item, changed);
    expect((await app.queue.pending()).map(({ kind }) => kind)).toEqual(['passage']);
    const before = app.writes.requests.length;
    app.writes.networkOff = false;
    app.writes.fallback = () => writeAnswers.ok(item);

    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
    await settle();

    expect(
      app.writes.requests.slice(before).map(({ method, path, body }) => [method, path, body]),
    ).toEqual([
      ['PATCH', `/api/items/${item.id}`, { passage: changed }],
      ['POST', `/api/items/${item.id}/analyze`, null],
    ]);
  });

  test('An immediate analysis drops the pending positions of its item', async () => {
    const item = anAnalysedItem(genericExample(), {
      title: 'Conférence Go',
      read_status: 'in_progress',
      read_progress: 0.1,
    });
    const app = await openFiche([item], serverWith(null));
    await layOutFiche({ templateBottom: 3_000 });
    app.writes.networkOff = true;
    await scrollFiche(0.4 * 2_200);
    await settle(5_000);
    app.writes.networkOff = false;
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    app.writes.fallback = () => writeAnswers.problem(503);

    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
    // Pinned while the server analyses: before it, the analysis would wait for the pin (RG-102).
    app.writes.networkOff = true;
    await chooseFromMenu('Épingler');
    expect((await app.queue.pending()).map((w) => w.kind).sort()).toEqual(['pin', 'reading']);
    app.writes.networkOff = false;
    // The analysis is accepted; the server cannot take the pin yet.
    held.release(writeAnswers.ok(item));
    await settle();

    expect((await app.queue.pending()).map((w) => w.kind)).toEqual(['pin']);
    expect(progressBodies(app)).toEqual([]);
  });
});
