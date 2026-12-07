// The annotations of an item, written from its fiche (RG-09, RG-78, RG-102): the sheet
// `annotations/[id]`, its « Enregistrer » and its discard question. On the app's real routes.
import { fireEvent, screen } from 'expo-router/testing-library';

import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { lastPage, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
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
});
