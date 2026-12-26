// An analysis waits for the changes of its item (offline-writes, capture-note design D21): paid
// before them, it would be made without them. On the app's real routes, for each place that asks
// one; « Relancer » of Réglages is in settings/failures.test.tsx.
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { anItem, lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { GONE } from '@/features/fiche/texts';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseFromMenu,
  layOutFiche,
  press,
  pressAlertButton,
  scrollFiche,
  settle,
  within,
  type App,
} from '@/testing/renderApp';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const NOT_ARRIVED = {
  title: 'Tes modifications ne sont pas encore arrivées au serveur.',
  message: 'Réessaie dans un instant.',
};

const fiche = () => within(screen.getByTestId('fiche-scroll'));

const readItem = () =>
  anAnalysedItem(genericExample(), {
    title: 'Conférence Go',
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
  });

/** The fiche of an item, on a server that takes every write, unless the test scripts its answer. */
const opened = (item: Item) =>
  openFiche([item], {
    server: (server) => {
      server.fallback = () => answers.page(lastPage({}, 'T2'));
    },
    writes: (writes) => {
      writes.fallback = () => writeAnswers.ok(item);
    },
  });

/** What the server received, in order: `PATCH`, `retry`, `analyze`… */
const received = (app: App) =>
  app.writes.requests.map(({ method, path }) =>
    method === 'POST' ? path.split('/').pop() : method,
  );

async function annotate(text: string): Promise<void> {
  await chooseFromMenu('Annoter');
  await fireEvent.changeText(screen.getByLabelText('Annotations'), text);
  await press(screen.getByRole('button', { name: 'Enregistrer' }));
  await settle();
}

/** Changes the note, and leaves the analysis it offers: the menu asks one in these tests. */
async function changeNote(text: string): Promise<void> {
  await chooseFromMenu('Ma note');
  await fireEvent.changeText(screen.getByLabelText('Ma note'), text);
  await press(screen.getByRole('button', { name: 'Enregistrer' }));
  await settle();
  await pressAlertButton('Plus tard');
}

const TEXT = 'Surtout le prix.';
const note = {
  make: () => changeNote(TEXT),
  kind: 'user_note',
  body: { user_note: TEXT, user_note_bases: [null] },
};
const annotations = {
  make: () => annotate(TEXT),
  kind: 'annotations',
  body: { annotations: TEXT },
};

const said = () => alertsShown().filter(({ title }) => title === NOT_ARRIVED.title);

describe('An analysis waits for the changes of its item', () => {
  test.each([
    ['An analysis leaves after the note', note],
    ['an analysis leaves after the annotations', annotations],
  ])('%s', async (_name, change) => {
    const app = await opened(readItem());
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await change.make();

    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
    await settle(5_000);
    expect(received(app)).toEqual(['PATCH']);
    // One gesture at a time while it waits, as while the server analyses.
    expect(fiche().getByText('Analyse en cours…')).toBeVisible();

    held.release(writeAnswers.ok(readItem()));
    await settle(1_000);

    expect(received(app)).toEqual(['PATCH', 'analyze']);
    expect(app.writes.requests[0]?.body).toEqual(change.body);
    expect(said()).toEqual([]);
  });

  test.each([
    ['An analysis does not leave without the note', note],
    ['an analysis does not leave without the annotations', annotations],
  ])('%s', async (_name, change) => {
    const app = await opened(readItem());
    app.writes.answer(writeAnswers.never());
    await change.make();

    await chooseFromMenu('Réanalyser cette nuit');
    await settle(9_000);
    expect(said()).toEqual([]);
    await settle(1_500);

    expect(said()).toEqual([expect.objectContaining(NOT_ARRIVED)]);
    expect(received(app)).toEqual(['PATCH']);
    expect((await app.queue.pending()).map(({ kind, acceptedMs }) => [kind, acceptedMs])).toEqual([
      [change.kind, null],
    ]);

    // Arrived later, the change does not bring back the analysis: he asks it again.
    await settle(60_000);
    await app.syncs({});
    await settle();
    expect(received(app)).not.toContain('retry');
    expect(said()).toHaveLength(1);

    await chooseFromMenu('Réanalyser cette nuit');
    await settle();
    expect(received(app).at(-1)).toBe('retry');
  });

  test('An analysis does not leave after a refused note', async () => {
    const app = await opened(readItem());
    app.writes.networkOff = true;
    await changeNote(TEXT);
    app.writes.networkOff = false;
    app.writes.answer(writeAnswers.problem(400));

    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
    await settle(1_000);

    expect(received(app)).toEqual(['PATCH']);
    // Told once, by the refusal itself: « not arrived yet, try again » would be false.
    expect(alertsShown().map(({ title }) => title)).toEqual([
      "Relancer l'analyse avec cette note ?",
      'Réanalyser maintenant ?',
      "Une modification n'a pas pu être appliquée",
    ]);
    expect(await app.queue.pending()).toEqual([]);
    await settle(20_000);
    expect(received(app)).toEqual(['PATCH']);
    expect(said()).toEqual([]);

    // Nothing waits any more: asked again, the analysis leaves.
    await chooseFromMenu('Réanalyser cette nuit');
    await settle();
    expect(received(app)).toEqual(['PATCH', 'retry']);
  });

  test('A change refused during the confirmation stops the analysis', async () => {
    const app = await opened(readItem());
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await annotate('Surtout le prix.');

    await chooseFromMenu('Réanalyser maintenant');
    const [confirmation] = alertsShown();
    expect(confirmation?.title).toBe('Réanalyser maintenant ?');
    held.release(writeAnswers.problem(400));
    await settle(1_000);
    expect(alertsShown().at(-1)?.title).toBe("Une modification n'a pas pu être appliquée");
    await act(async () => {
      confirmation?.buttons.find(({ text }) => text === 'Réanalyser')?.onPress?.();
    });
    await settle(1_000);

    expect(received(app)).toEqual(['PATCH']);

    // Asked again, knowing it, the analysis leaves.
    await chooseFromMenu('Réanalyser maintenant');
    await pressAlertButton('Réanalyser');
    await settle();
    expect(received(app)).toEqual(['PATCH', 'analyze']);
  });

  test('a change of an item deleted elsewhere is told by the answer to the analysis', async () => {
    const app = await opened(readItem());
    app.writes.networkOff = true;
    await annotate('Surtout le prix.');
    app.writes.networkOff = false;
    app.writes.fallback = () => writeAnswers.problem(404);

    await chooseFromMenu('Réanalyser cette nuit');
    await settle(1_000);

    expect(received(app)).toEqual(['PATCH', 'retry']);
    expect(alertsShown().map(({ title }) => title)).toEqual([GONE]);
  });

  test('A reading position does not hold back an analysis', async () => {
    const item = anAnalysedItem(genericExample(), {
      title: 'Conférence Go',
      read_status: 'in_progress',
      read_progress: 0.1,
    });
    const app = await opened(item);
    await layOutFiche({ templateBottom: 3_000 });
    app.writes.answer(writeAnswers.never());
    await scrollFiche(0.4 * 2_200);
    await settle(5_000);
    expect(received(app)).toEqual(['PUT']);
    expect((await app.queue.pending()).map(({ kind }) => kind)).toEqual(['reading']);

    await chooseFromMenu('Réanalyser cette nuit');
    await settle(100);

    expect(received(app)).toEqual(['PUT', 'retry']);
    expect(said()).toEqual([]);
  });

  test.each([
    ['Relancer cette nuit', 'retry', null],
    ['Analyser maintenant · plein tarif', 'analyze', 'Analyser'],
  ] as const)('« %s » of a failed item waits too', async (button, sent, confirmation) => {
    const app = await opened(
      anItem({ title: 'En échec', status: 'failed', last_error: 'too_long' }),
    );
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await chooseFromMenu('Épingler');

    await press(fiche().getByRole('button', { name: button }));
    if (confirmation !== null) {
      await pressAlertButton(confirmation);
    }
    await settle(2_000);
    expect(received(app)).toEqual(['PATCH']);

    held.release(writeAnswers.ok({}));
    await settle(1_000);
    expect(received(app)).toEqual(['PATCH', sent]);
  });
});
