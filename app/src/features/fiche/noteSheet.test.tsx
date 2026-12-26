// The capture note, or the text of a note, changed from the fiche (RG-03, RG-102, capture-note design
// D21): the sheet « Ma note » (`note/[id]`), its two ways in, its starters, and what it says of the
// AI. On the app's real routes. What follows a changed note is in noteAnalysis.test.tsx, what the
// sheet has in common with the annotations in annotations.test.tsx.
import { fireEvent, screen } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import { busyCopy } from '@/features/classification/__fixtures__/followedItem';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { createItemWrites } from '@/features/offline/itemWrites';
import { watchFields } from '@/testing/fieldCommands';
import {
  alertsShown,
  chooseFromMenu,
  ficheMenu,
  goBack,
  listedTitles,
  moveKeyboard,
  press,
  pressAlertButton,
  pressTab,
  settle,
  styleOf,
  typeSearch,
  within,
  type App,
  type AppOptions,
} from '@/testing/renderApp';

const fiche = () => within(screen.getByTestId('fiche-scroll'));
const input = () => screen.getByLabelText('Ma note');
const saveButton = () => screen.getByRole('button', { name: 'Enregistrer' });
const edit = () => press(fiche().getByRole('button', { name: 'Modifier la note de capture' }));

const STARTERS = ['Cherche…', 'Compare avec…', 'Surtout…', 'Sans…'];
const shownStarters = () =>
  STARTERS.filter((name) => screen.queryByRole('button', { name }) !== null);

/** The syncs after the launch fail, the writes wait: the app says « Hors ligne ». */
const offline: Pick<AppOptions, 'server' | 'writes'> = {
  server: (server) => {
    server.fallback = () => answers.noAnswer();
  },
  writes: (writes) => {
    writes.networkOff = true;
  },
};

const read = { read_status: 'read', read_progress: 1, read_at: '2026-11-25T08:00:00Z' } as const;
const aLink = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), { title: 'Conférence Go', ...read, ...overrides });
const aNote = (overrides: Partial<Item> = {}) =>
  aLink({ title: 'Idée', kind: 'note', url: null, site_name: null, ...overrides });

const pendingBodies = async (app: App) => (await app.queue.pending()).map(({ body }) => body);

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The capture note is changed from the fiche', () => {
  test('A changed note is shown at once', async () => {
    const app = await openFiche([aLink({ user_note: 'à lire' })], offline);

    await edit();
    expect(input().props.value).toBe('à lire');
    await fireEvent.changeText(input(), 'à lire, cherche le prix');
    await press(saveButton());
    await settle();

    expect(fiche().getByText('Note de capture')).toBeVisible();
    expect(fiche().getByText('à lire, cherche le prix')).toBeVisible();
    expect(await app.queue.pending()).toEqual([
      expect.objectContaining({
        body: { user_note: 'à lire, cherche le prix', user_note_bases: ['à lire'] },
        acceptedMs: null,
      }),
    ]);
    await goBack();
    await pressTab('library');
    await typeSearch('prix');
    await settle();
    expect(listedTitles()).toEqual(['Conférence Go']);
  });

  test('A first note is written from the menu', async () => {
    const app = await openFiche([aLink()], offline);
    expect(fiche().queryByText('Note de capture')).toBeNull();

    await chooseFromMenu('Ma note');
    const asked = watchFields();
    await press(screen.getByRole('button', { name: 'Cherche…' }));
    expect(input()).toHaveDisplayValue('Cherche ');
    // What follows is typed after the space.
    expect(asked).toEqual([
      { command: 'focus', field: 'Ma note' },
      { command: 'select', field: 'Ma note', range: [8, 8] },
    ]);
    await fireEvent.changeText(input(), 'Cherche le prix');
    await press(saveButton());
    await settle();

    expect(fiche().getByText('Note de capture')).toBeVisible();
    expect(fiche().getByText('Cherche le prix')).toBeVisible();
    expect(await pendingBodies(app)).toEqual([
      { user_note: 'Cherche le prix', user_note_bases: [null] },
    ]);
  });

  test('The text of a note cannot be saved blank', async () => {
    const app = await openFiche([aNote({ user_note: 'Une idée.' })], offline);
    expect(ficheMenu().queryByRole('button', { name: 'Ma note' })).toBeNull();

    await chooseFromMenu('Le texte de la note');
    expect(shownStarters()).toEqual([]);
    expect(saveButton()).toBeEnabled();
    for (const blank of ['', ' \n ']) {
      await fireEvent.changeText(input(), blank);
      expect(saveButton()).toBeDisabled();
    }

    await fireEvent.changeText(input(), 'Une autre idée.');
    await press(saveButton());
    await settle();
    expect(fiche().getByText('Une autre idée.')).toBeVisible();
    expect(await pendingBodies(app)).toEqual([
      { user_note: 'Une autre idée.', user_note_bases: ['Une idée.'] },
    ]);
  });

  test('« Modifier » opens the text of a note too', async () => {
    await openFiche([aNote({ user_note: 'Une idée.' })], offline);

    await press(fiche().getByRole('button', { name: 'Modifier le texte de la note' }));

    expect(input().props.value).toBe('Une idée.');
  });

  test.each<[string, Partial<Item>]>([
    ['a link', {}],
    ['an image', { kind: 'image', url: null, site_name: null }],
  ])('emptying the note of %s clears it', async (_kind, overrides) => {
    const app = await openFiche([aLink({ user_note: 'à lire', ...overrides })], offline);

    await edit();
    expect(shownStarters()).toEqual(STARTERS);
    await fireEvent.changeText(input(), ' \n');
    await press(saveButton());
    await settle();

    expect(fiche().queryByText('Note de capture')).toBeNull();
    expect(await pendingBodies(app)).toEqual([{ user_note: null, user_note_bases: ['à lire'] }]);
  });

  test('A private item says that its note stays home', async () => {
    await openFiche([aLink({ user_note: 'à lire', is_private: true })], offline);

    await edit();

    expect(
      screen.getByText("Un élément privé n'est jamais envoyé à l'IA, sa note non plus."),
    ).toBeVisible();
    expect(shownStarters()).toEqual([]);
    expect(screen.queryByText(/prochaine analyse/)).toBeNull();
  });

  test('Closing the note with changes asks first', async () => {
    const item = aLink({ user_note: 'à lire' });
    const app = await openFiche([item]);
    await edit();
    await fireEvent.changeText(input(), 'à jeter');

    await press(screen.getByRole('button', { name: 'Annuler' }));
    expect(alertsShown().map(({ title }) => title)).toEqual(['Abandonner les modifications ?']);
    await pressAlertButton('Abandonner');
    await settle();

    expect(app.pathname()).toBe(`/item/${item.id}`);
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull();
    expect(await app.queue.pending()).toEqual([]);
    expect(app.writes.requests).toEqual([]);
  });

  test('a note the iPhone could not keep is said, and stays in the sheet', async () => {
    const item = aLink({ user_note: 'à lire' });
    const app = await openFiche([item]);
    app.writes.networkOff = true;
    await edit();
    await fireEvent.changeText(input(), 'cherche le prix');
    jest.spyOn(app.engine, 'writeItem').mockRejectedValueOnce(new Error('disk I/O error'));

    await press(saveButton());
    await settle();

    // Nothing kept: no analysis is offered for it.
    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(input().props.value).toBe('cherche le prix');
  });

  test('a note grown while its sheet is open is sent with the one the sheet started from', async () => {
    const item = aLink({ user_note: 'à lire' });
    const app = await openFiche([item]);
    app.writes.networkOff = true;
    await edit();
    await fireEvent.changeText(input(), 'cherche le prix');

    // The link shared again from Safari meanwhile (RG-04): the server keeps it, told of the base.
    await app.syncs({ items: [{ ...item, user_note: 'à lire\n\n2026-12-03 — pour Léa' }] }, 'T3');
    expect(input().props.value).toBe('cherche le prix');
    await press(saveButton());
    await settle();

    expect(await pendingBodies(app)).toEqual([
      { user_note: 'cherche le prix', user_note_bases: ['à lire'] },
    ]);
  });

  test('a long note scrolls in its field, its starters still under it', async () => {
    const long = Array.from({ length: 80 }, (_, line) => `Ligne ${line}`).join('\n');
    await openFiche([aLink({ user_note: long })], offline);

    await edit();

    const { minHeight, maxHeight } = styleOf(input());
    expect(maxHeight).toBe(minHeight);
    expect(shownStarters()).toEqual(STARTERS);
  });

  test('the keyboard covers neither the field nor its starters: the sheet scrolls past them', async () => {
    await openFiche([aLink()], offline);
    await chooseFromMenu('Ma note');
    const sheet = () => screen.getByTestId('item-text').props;
    const room = () => Number(StyleSheet.flatten(sheet().contentContainerStyle).paddingBottom);
    const atRest = room();

    await moveKeyboard(336);

    expect(room()).toBe(atRest + 336);
    expect(sheet().keyboardDismissMode).toBe('interactive');
    // Never with the insets of the native header, which React Native then forgets.
    expect(sheet().automaticallyAdjustKeyboardInsets).toBeUndefined();
    await moveKeyboard(0);
    expect(room()).toBe(atRest);
  });

  test('opened again before the copy has the last note, the sheet starts from it', async () => {
    const item = aLink({ user_note: 'à lire' });
    const app = await openFiche([item]);
    app.writes.networkOff = true;
    const free = busyCopy(app);
    void createItemWrites(app.engine).setUserNote(item.id, { text: 'B', from: 'à lire' });

    await edit();

    expect(input().props.value).toBe('B');
    await free();
    expect(input().props.value).toBe('B');
  });
});

describe('The sheet says what becomes of a note no analysis is offered for', () => {
  const NEXT = 'Ta note comptera à la prochaine analyse.';
  const LEFT = "L'analyse de cette nuit est partie avec l'ancienne note.";
  const HOME = "Un élément privé n'est jamais envoyé à l'IA, sa note non plus.";
  const said = () => [NEXT, LEFT, HOME].filter((text) => screen.queryByText(text) !== null);

  test.each<[string, Item, string[]]>([
    ['an analysed item offline', aLink(), [NEXT]],
    ['an item not analysed yet', anItem({ title: 'Conférence Go' }), [NEXT]],
    ['a failed item', anItem({ title: 'Conférence Go', status: 'failed' }), [NEXT]],
    ['one queued again', aLink({ status: 'extracted' }), [NEXT]],
    ["one in tonight's batch", anItem({ title: 'Conférence Go', status: 'submitted' }), [LEFT]],
    ['one sent again tonight', aLink({ status: 'submitted' }), [LEFT]],
    // The batch gone, its answer is kept (RG-14): what matters is that nothing else leaves.
    ['a private one in the batch', aLink({ status: 'submitted', is_private: true }), [HOME]],
    ['a note', aNote({ title: 'Conférence Go', user_note: 'Une idée.' }), [NEXT]],
    // Neither is true of it: no AI will ever read it, and it is not private (RG-125).
    [
      'one kept as a link',
      anItem({ title: 'Conférence Go', status: 'extracted', link_only: true }),
      [],
    ],
  ])('%s', async (_what, item, expected) => {
    await openFiche([item], offline);

    await chooseFromMenu(item.kind === 'note' ? 'Le texte de la note' : 'Ma note');

    expect(input()).toBeVisible();
    expect(said()).toEqual(expected);
  });

  test('with the network an analysed item is asked instead', async () => {
    await openFiche([aLink()]);

    await chooseFromMenu('Ma note');

    expect(said()).toEqual([]);
  });

  // RG-125: no AI ever reads it, nor a word a starter would begin.
  test('An item kept as a link promises nothing of its note', async () => {
    const kept = { title: 'Conférence Go', user_note: 'à lire', status: 'extracted' } as const;
    await openFiche([anItem({ ...kept, link_only: true })]);

    await chooseFromMenu('Ma note');

    expect(input().props.value).toBe('à lire');
    expect(shownStarters()).toEqual([]);
    expect(said()).toEqual([]);
  });
});
