// The choice of the type, opened from the header of a fiche (item-fiche, secondary-categories design D8),
// on the app's real routes: saved at once through the queue, with or without network, and undone from the
// message shown once the sheet is closed. « Ranger » has its own tests, in `sheet/`.
import { act, screen } from 'expo-router/testing-library';

import { pressUndo, toastText } from '@/features/edition/__fixtures__/edition';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  alertsShown,
  allTexts,
  press,
  settle,
  swipeSheetDown,
  textOf,
  within,
  type App,
} from '@/testing/renderApp';

import { busyCopy, patches } from './__fixtures__/followedItem';
import { anItemIn, DEV, fiche, showFiche } from './sheet/__fixtures__/filingSheet';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const typeSheet = () => within(screen.getByTestId('item-type-sheet'));
const type = (name: string) => typeSheet().getByRole('button', { name: new RegExp(`^${name}, `) });
const chooseTypeOf = () => press(fiche().getByRole('button', { name: /^Type, / }));

/** The next write of the item waits, then fails once the function answered is called. */
function failingWrite(app: App): () => Promise<void> {
  let fail: () => void = () => undefined;
  jest.spyOn(app.engine, 'writeItem').mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        fail = () => reject(new Error('disk I/O error'));
      }),
  );
  return async () => {
    await act(async () => fail());
    await settle();
  };
}

describe('The type is chosen from the header', () => {
  test('A type is chosen in two touches', async () => {
    const item = anItemIn(DEV, [], { site_name: 'exemple.fr', reading_minutes: 4 });
    const app = await showFiche(item);
    const written = () => allTexts(screen.getByTestId('fiche-template')).map(textOf);
    const before = written();

    await press(fiche().getByRole('button', { name: 'Type, exemple.fr · Astuce · 4 min' }));
    await settle();
    expect(app.pathname()).toBe(`/item-type/${item.id}`);
    expect(typeSheet().getByText('La fiche garde sa mise en forme.')).toBeVisible();
    await press(type('Tuto'));
    await settle();

    expect(patches(app)).toEqual([{ content_type: 'tutorial' }]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(fiche().getByText('exemple.fr · Tuto · 4 min')).toBeVisible();
    expect(written()).toEqual(before);
  });

  test('An item without a type is given one', async () => {
    const item = anItem({
      title: 'Journal',
      is_private: true,
      status: 'extracted',
      reading_minutes: null,
    });
    const app = await showFiche(item);

    await press(fiche().getByText('Choisir un type'));
    await settle();
    // It has no fiche to keep.
    expect(typeSheet().queryByText('La fiche garde sa mise en forme.')).toBeNull();
    await press(type('Note'));
    await settle();

    expect(fiche().getByText('example.com · Note')).toBeVisible();
    expect(app.writes.requests.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['PATCH', `/api/items/${item.id}`, { content_type: 'note' }],
    ]);
  });

  test('the sheet stays open when the type could not be kept', async () => {
    const item = anItemIn(DEV);
    const app = await showFiche(item);
    await chooseTypeOf();
    await settle();
    const fail = failingWrite(app);

    await press(type('Tuto'));
    await fail();

    expect(alertsShown()).toMatchObject([{ title: 'Enregistrement impossible' }]);
    expect(app.pathname()).toBe(`/item-type/${item.id}`);
    expect(type('Astuce').props.accessibilityState).toMatchObject({ selected: true });
  });

  test('Touching the current type writes nothing', async () => {
    const item = anItemIn(DEV);
    const app = await showFiche(item);
    await chooseTypeOf();
    await settle();

    await press(type('Astuce'));
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(patches(app)).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('opened again at once, the sheet starts from the last choice', async () => {
    const app = await showFiche(anItemIn(DEV));
    const free = busyCopy(app);
    await chooseTypeOf();
    await press(type('Tuto'));
    await swipeSheetDown();

    await chooseTypeOf();

    expect(type('Tuto').props.accessibilityState).toMatchObject({ selected: true });
    await free();
  });
});

describe('A type given from the fiche can be undone', () => {
  const COLON = `${NO_BREAK_SPACE}:`;
  const hasUndo = () =>
    within(screen.getByTestId('toast')).queryByRole('button', { name: 'Annuler' }) !== null;

  test('Annuler brings back the type', async () => {
    const app = await showFiche(anItemIn(DEV));
    await chooseTypeOf();
    await settle();
    await press(type('Tuto'));
    await settle();
    expect(toastText()).toBe(`Type${COLON} Tuto.`);

    await pressUndo();
    await settle();

    expect(fiche().getByText(/ · Astuce · /)).toBeVisible();
    expect(patches(app).at(-1)).toEqual({ content_type: 'tip' });
  });

  test('A first type is said without Annuler', async () => {
    await showFiche(anItemIn(DEV, [], { content_type: null }));
    await chooseTypeOf();
    await settle();
    await press(type('Note'));
    await settle();

    expect(toastText()).toBe(`Type${COLON} Note.`);
    expect(hasUndo()).toBe(false);
  });
});
