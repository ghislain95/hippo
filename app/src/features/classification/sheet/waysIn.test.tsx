// The ways into « Ranger » from a fiche (item-fiche, filing-sheet design D1), on the app's real routes:
// its category, « Aussi dans », « À trier » and « Corriger… » open the sheet on the categories, its type
// on the types. The review and « À lire » have theirs in their own tests.
import { act, screen } from 'expo-router/testing-library';

import { toastText } from '@/features/edition/__fixtures__/edition';
import { setFontScale } from '@/features/library/__fixtures__/entries';
import { anItem, aTag } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  allTexts,
  chooseFromMenu,
  followLink,
  goBack,
  headerTitles,
  press,
  renderApp,
  settle,
  textOf,
} from '@/testing/renderApp';

import { patches } from '../__fixtures__/followedItem';
import { filingHref } from '../index';
import {
  anItemIn,
  button,
  cancel,
  DEV,
  fiche,
  FLAT,
  INFRA,
  kind,
  kindValues,
  list,
  openKind,
  save,
  showFiche,
  type,
  TYPES,
} from './__fixtures__/filingSheet';

// The size of jest is an accessibility one, where the button is in the bar (`layout.test.tsx`).
beforeEach(() => setFontScale(1));

afterEach(async () => {
  jest.restoreAllMocks();
  await setFontScale();
  await tearDown();
});

/** The kind the sheet shows. */
const openedOn = () =>
  ['Catégorie', 'Type', 'Tags'].filter((of) => kind(of).props.accessibilityState.selected);
/** What the sheet is titled. */
const titles = () => headerTitles().filter((title) => title === 'Ranger' || title === 'Corriger');
const touch = async (name: string | RegExp) => {
  await press(fiche().getByRole('button', { name }));
  await settle();
};

describe('The fiche opens the sheet that files its item', () => {
  test('Each way in opens the sheet on its kind', async () => {
    const item = anItemIn(DEV, [INFRA], { site_name: 'exemple.fr', reading_minutes: 4 });
    const app = await showFiche(item);
    const ways: [string, () => Promise<void>][] = [
      ['Dev', () => press(fiche().getByText('Dev'))],
      ['Aussi dans Infra', () => press(fiche().getByText('Aussi dans Infra'))],
      ['the type', () => press(fiche().getByText('exemple.fr · Astuce · 4 min'))],
      ['Corriger…', () => chooseFromMenu('Corriger…')],
    ];

    const opened: unknown[] = [];
    for (const [way, open] of ways) {
      await open();
      await settle();
      expect(app.pathname()).toBe(`/filing/${item.id}`);
      opened.push([way, ...titles(), ...openedOn()]);
      await cancel();
      expect(app.pathname()).toBe(`/item/${item.id}`);
    }

    expect(opened).toEqual([
      ['Dev', 'Ranger', 'Catégorie'],
      ['Aussi dans Infra', 'Ranger', 'Catégorie'],
      ['the type', 'Ranger', 'Type'],
      ['Corriger…', 'Corriger', 'Catégorie'],
    ]);
    expect(app.writes.requests).toEqual([]);
    expect(await app.queue.pending()).toEqual([]);
  });

  test('A type is chosen from the header', async () => {
    const item = anItemIn(DEV, [], { site_name: 'exemple.fr', reading_minutes: 4 });
    const app = await showFiche(item);
    const written = () => allTexts(screen.getByTestId('fiche-template')).map(textOf);
    const before = written();

    await touch('Type, exemple.fr · Astuce · 4 min');
    expect(type('Astuce').props.accessibilityState).toMatchObject({ selected: true });
    expect(list().getByText('La fiche garde sa mise en forme.')).toBeVisible();
    await press(type('Tuto'));
    expect(app.writes.requests).toEqual([]);
    await save('Ranger dans Dev');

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
    expect(list().queryByText('La fiche garde sa mise en forme.')).toBeNull();
    await press(type('Note'));
    await save('Garder dans À trier');

    expect(fiche().getByText('example.com · Note')).toBeVisible();
    expect(app.writes.requests.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['PATCH', `/api/items/${item.id}`, { content_type: 'note' }],
    ]);
  });

  test('the current type touched writes nothing', async () => {
    const app = await showFiche(anItemIn(DEV));
    await touch(/^Type, /);

    await press(type('Astuce'));
    await save('Ranger dans Dev');

    expect(app.writes.requests).toEqual([]);
    expect(toastText()).toBeNull();
  });

  test('the category and the type touched at once open one sheet', async () => {
    const item = anItemIn(DEV);
    const app = await showFiche(item);
    const category = fiche().getByRole('button', { name: /^Ranger, / });
    const ofType = fiche().getByRole('button', { name: /^Type, / });

    await act(async () => {
      category.props.onClick({ nativeEvent: {} });
      ofType.props.onClick({ nativeEvent: {} });
    });
    await settle();
    expect(app.pathname()).toBe(`/filing/${item.id}`);
    // The last one touched.
    expect(openedOn()).toEqual(['Type']);
    await goBack();

    expect(app.pathname()).toBe(`/item/${item.id}`);
  });
});

describe('One sheet files an item', () => {
  test('The sheet has the name of what was touched', async () => {
    const item = anItemIn(DEV);
    const opened: unknown[] = [];
    const look = async () => {
      await settle();
      expect(button('Ranger dans Dev')).toBeVisible();
      opened.push(...titles());
    };
    const app = await showFiche(item);
    for (const open of [
      () => press(fiche().getByRole('button', { name: /^Ranger, / })),
      () => press(fiche().getByRole('button', { name: /^Type, / })),
      () => chooseFromMenu('Corriger…'),
    ]) {
      await open();
      await look();
      await cancel();
      expect(app.pathname()).toBe(`/item/${item.id}`);
    }
    await followLink(filingHref(item.id));
    await look();

    expect(opened).toEqual(['Ranger', 'Ranger', 'Corriger', 'Ranger']);
  });

  test('At the largest text sizes Corriger still ends by Ranger', async () => {
    await setFontScale(3.571);
    await showFiche(anItemIn(DEV));

    await chooseFromMenu('Corriger…');
    await settle();

    expect(titles()).toEqual(['Corriger']);
    expect(button('Ranger')).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Corriger' })).toBeNull();
  });
});

describe('The sheet opens by the address of an item', () => {
  const item = anItemIn(DEV, [], { tag_ids: [1] });
  const openAt = (initialUrl: string) =>
    renderApp({
      content: { categories: FLAT, contentTypes: TYPES, tags: [aTag(1, 'java')], items: [item] },
      initialUrl,
    });

  test('on its categories, with the three values of the item', async () => {
    await openAt(String(filingHref(item.id)));

    expect(kindValues()).toEqual(['Catégorie, Dev', 'Type, Astuce', 'Tags, java']);
    expect(openedOn()).toEqual(['Catégorie']);
    expect(button('Ranger dans Dev')).toBeVisible();
  });

  test.each([
    ['type', 'Type'],
    ['tags', 'Tags'],
    ['nothing', 'Catégorie'],
    ['type&kind=tags', 'Catégorie'],
  ])('with kind=%s, on « %s »', async (asked, shown) => {
    await openAt(`/filing/${item.id}?kind=${asked}`);

    expect(openedOn()).toEqual([shown]);
  });

  test.each([
    ['correct', 'Corriger'],
    ['Ranger', 'Ranger'],
    ['correct&as=correct', 'Ranger'],
  ])('with as=%s, titled « %s »', async (asked, title) => {
    await openAt(`/filing/${item.id}?as=${asked}`);

    expect(titles()).toEqual([title]);
  });

  test('the kind it opens on is left by a touch', async () => {
    await openAt(String(filingHref(item.id, 'type')));

    await openKind('Catégorie');

    expect(openedOn()).toEqual(['Catégorie']);
    expect(list().getAllByTestId('category')).toHaveLength(FLAT.length);
  });
});
