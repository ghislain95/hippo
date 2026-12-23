// The annotations of an item, written from its fiche (RG-09, RG-78, RG-102): the sheet
// `annotations/[id]`, its « Enregistrer » and its discard question. On the app's real routes.
import { router } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';

import { busyCopy } from '@/features/classification/__fixtures__/followedItem';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  goBack,
  listedTitles,
  press,
  pressAlertButton,
  pressTab,
  settle,
  typeSearch,
  within,
} from '@/testing/renderApp';

const fiche = () => within(screen.getByTestId('fiche-scroll'));
const input = () => screen.getByLabelText('Annotations');

const readItem = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), {
    title: 'Conférence Go',
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
    ...overrides,
  });

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('Annotations are written from the fiche', () => {
  test('Saved annotations are shown and searchable at once', async () => {
    await openFiche([readItem()], {
      server: (server) => {
        server.fallback = () => answers.noAnswer();
      },
      writes: (writes) => {
        writes.networkOff = true;
      },
    });

    await press(fiche().getByText('＋ Ajouter une annotation'));
    await fireEvent.changeText(input(), '\n À relire avant la migration. \n');
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();

    expect(fiche().getByText('Mes annotations')).toBeVisible();
    expect(fiche().getByText('À relire avant la migration.')).toBeVisible();
    await goBack();
    await pressTab('library');
    await typeSearch('migration');
    await settle();
    expect(listedTitles()).toEqual(['Conférence Go']);
  });

  test('Emptying the text clears the annotations', async () => {
    const item = readItem({ annotations: 'À relire.' });
    const app = await openFiche([item], {
      server: (server) => {
        server.answer(answers.page(lastPage({}, 'T2')));
        server.fallback = () =>
          answers.page(lastPage({ items: [{ ...item, annotations: null }] }, 'T3'));
      },
      writes: (writes) => {
        writes.fallback = () => writeAnswers.ok({ ...item, annotations: null });
      },
    });
    expect(fiche().getByText('À relire.')).toBeVisible();

    await press(fiche().getByRole('button', { name: 'Modifier les annotations' }));
    expect(input().props.value).toBe('À relire.');
    await fireEvent.changeText(input(), '');
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();

    expect(app.writes.requests.map((r) => r.body)).toEqual([{ annotations: null }]);
    expect(fiche().getByText('＋ Ajouter une annotation')).toBeVisible();
    expect(fiche().queryByText('Mes annotations')).toBeNull();
  });

  test('Closing with changes asks to abandon them', async () => {
    const item = readItem();
    const app = await openFiche([item]);
    await press(fiche().getByText('＋ Ajouter une annotation'));
    await fireEvent.changeText(input(), 'Brouillon');

    await press(screen.getByRole('button', { name: 'Annuler' }));
    expect(alertsShown().map((a) => a.title)).toEqual(['Abandonner les modifications ?']);
    await pressAlertButton('Abandonner');
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(screen.queryByLabelText('Annotations')).toBeNull();
    expect(await app.queue.pending()).toEqual([]);
    expect(app.writes.requests).toEqual([]);
  });

  test('Closing without changes asks nothing', async () => {
    const item = readItem({ annotations: 'À relire.' });
    const app = await openFiche([item]);
    await press(fiche().getByRole('button', { name: 'Modifier les annotations' }));

    await press(screen.getByRole('button', { name: 'Annuler' }));

    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(screen.queryByLabelText('Annotations')).toBeNull();
  });

  test('Opened again before the copy has the last text, the sheet starts from it', async () => {
    const item = readItem({ annotations: 'À relire.' });
    const app = await openFiche([item]);
    app.writes.networkOff = true;
    const free = busyCopy(app);
    void createItemWrites(app.engine).setAnnotations(item.id, 'À relire avant la migration.');

    await press(fiche().getByRole('button', { name: 'Modifier les annotations' }));

    expect(input().props.value).toBe('À relire avant la migration.');
    await free();
    expect(input().props.value).toBe('À relire avant la migration.');
  });

  test('A text the iPhone could not keep is said, and stays in the sheet', async () => {
    const item = readItem({ annotations: 'À relire.' });
    const app = await openFiche([item]);
    app.writes.networkOff = true;
    await press(fiche().getByRole('button', { name: 'Modifier les annotations' }));
    await fireEvent.changeText(input(), 'À relire avant la migration.');
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));

    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(input().props.value).toBe('À relire avant la migration.');

    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect((await app.queue.pending()).map(({ body }) => body)).toEqual([
      { annotations: 'À relire avant la migration.' },
    ]);
  });

  test('Back to the first text after one the iPhone could not keep, it is written again', async () => {
    // The first text may be in the queue: only the copy failed.
    const item = readItem({ annotations: 'À relire.' });
    const app = await openFiche([item]);
    app.writes.networkOff = true;
    await press(fiche().getByRole('button', { name: 'Modifier les annotations' }));
    await fireEvent.changeText(input(), 'À jeter.');
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();
    await fireEvent.changeText(input(), 'À relire.');

    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await settle();

    expect((await app.queue.pending()).map(({ body }) => body)).toEqual([
      { annotations: 'À relire.' },
    ]);
  });

  test('Nothing changes in the sheet while the text is being kept', async () => {
    const item = readItem({ annotations: 'À relire.' });
    const app = await openFiche([item]);
    app.writes.networkOff = true;
    await press(fiche().getByRole('button', { name: 'Modifier les annotations' }));
    await fireEvent.changeText(input(), 'À relire avant la migration.');
    const free = busyCopy(app);

    await press(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(input().props.editable).toBe(false);
    for (const name of ['Annuler', 'Enregistrer']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
    await free();
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByText('À relire avant la migration.')).toBeVisible();
  });

  test('An item deleted meanwhile leaves the text, which cannot be saved', async () => {
    const item = readItem({ annotations: 'À relire.' });
    const app = await openFiche([item]);
    await press(fiche().getByRole('button', { name: 'Modifier les annotations' }));
    await fireEvent.changeText(input(), 'À relire avant la migration.');

    await app.syncs({ deletedItems: [item.id] }, 'T3');

    expect(input().props.value).toBe('À relire avant la migration.');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  });

  test('A sheet covered while its text was kept can be used again', async () => {
    const item = readItem({ annotations: 'À relire.' });
    const app = await openFiche([item]);
    app.writes.networkOff = true;
    await press(fiche().getByRole('button', { name: 'Modifier les annotations' }));
    await fireEvent.changeText(input(), 'À relire avant la migration.');
    const free = busyCopy(app);
    await press(screen.getByRole('button', { name: 'Enregistrer' }));
    await act(async () => router.push('/settings'));
    await free();

    await act(async () => router.back());

    expect(input().props.value).toBe('À relire avant la migration.');
    expect(input().props.editable).toBe(true);
    await press(screen.getByRole('button', { name: 'Annuler' }));
    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
  });
});
