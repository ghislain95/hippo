// The sheet that creates or edits a content type (content-type-create design D7), on the app's
// real routes.
import { fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { aContentType, lastPage, type ContentType } from '@/features/offline/__fixtures__/builders';
import { answers } from '@/features/offline/__fixtures__/fakeServer';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  chooseAction,
  headerTitles,
  moveKeyboard,
  press,
  pressAlertButton,
  renderApp,
  scrollCommands,
  setHeaderHeight,
  settle,
  styleOf,
  swipeSheetDown,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { row, sent, shelves, showShelves } from './__fixtures__/shelves';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const AI_READS = "Le nom et cette phrase sont lus par l'IA pour reconnaître ce type.";
const GENERIC_FICHES = 'Ses éléments prennent une fiche générique.';
const NAME = 'Nom';
const WHEN = "Quand l'utiliser (facultatif)";

const tuto = aContentType('tutorial', 'Tuto', { description: 'Des étapes à suivre.' });
const podcast = aContentType('podcast', 'Podcast', {
  description: 'Un épisode à écouter.',
  has_template: false,
});

const button = (name: string) => screen.getByRole('button', { name });
const field = (label: string) => screen.getByLabelText(label);
const type = async (label: string, text: string) => {
  await fireEvent.changeText(field(label), text);
  await settle(50);
};
const openNew = () => press(shelves().getByRole('button', { name: 'Nouveau type' }));
const edit = (name: string) => chooseAction(row(name), 'Modifier…');

describe('A type is created and edited in one sheet that tells the AI reads it', () => {
  test('A type is created', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    const syncsBefore = app.server.requests.length;

    await openNew();
    expect(screen.getByText(AI_READS)).toBeVisible();
    expect(screen.getByText(GENERIC_FICHES)).toBeVisible();
    expect(button('Créer')).toBeDisabled();
    await type(NAME, '   ');
    expect(button('Créer')).toBeDisabled();
    await type(NAME, 'Podcast');
    await type(WHEN, 'Un épisode à écouter.');
    await press(button('Créer'));
    expect(app.server.requests).toHaveLength(syncsBefore);
    held.release(writeAnswers.created(podcast));
    await settle();

    expect(sent(app)).toEqual([
      ['POST', '/api/content-types', { name: 'Podcast', description: 'Un épisode à écouter.' }],
    ]);
    expect(app.pathname()).toBe('/library');
    expect(app.server.requests).toHaveLength(syncsBefore + 1);
  });

  test('A type is renamed alone', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    app.writes.answer(writeAnswers.ok({ ...tuto, name: 'Pas à pas' }));

    await edit('Tuto');
    expect(headerTitles()).toContain('Modifier');
    expect(screen.getByText(AI_READS)).toBeVisible();
    expect(screen.queryByText(GENERIC_FICHES)).toBeNull();
    expect(field(WHEN).props.value).toBe('Des étapes à suivre.');
    expect(button('Enregistrer')).toBeDisabled();
    await type(NAME, 'Pas à pas');
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/content-types/tutorial', { name: 'Pas à pas' }]]);
    expect(app.pathname()).toBe('/library');
  });

  test('A description is cleared from the sheet', async () => {
    const app = await showShelves({ content: { contentTypes: [podcast] } });
    app.writes.answer(writeAnswers.ok({ ...podcast, description: null }));

    await edit('Podcast');
    expect(screen.getByText(GENERIC_FICHES)).toBeVisible();
    await type(WHEN, '');
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/content-types/podcast', { description: null }]]);
  });

  test('A proposed type shows why it was proposed', async () => {
    await showShelves({
      content: {
        contentTypes: [
          aContentType('video_guide', 'Guide vidéo', {
            status: 'proposed',
            has_template: false,
            proposal_reason: 'Vidéos pas à pas.',
          }),
        ],
      },
    });

    await edit('Guide vidéo');

    expect(screen.getByText(/Vidéos pas à pas\./)).toBeVisible();
    expect(
      screen.getByText("Proposé par l'IA. Renommer l'accepte ; changer la phrase, non."),
    ).toBeVisible();
    // The reason speaks of an item: it is never copied where the AI reads (RG-12).
    expect(field(WHEN).props.value).toBe('');
  });

  test('A taken type name is said under the field', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    app.writes.answer(writeAnswers.problem(409, 'urn:hippo:problem:name-taken', 'Pris.'));
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

    await openNew();
    await type(NAME, 'Recette');
    await type(WHEN, 'Un plat à refaire.');
    await press(button('Créer'));
    await settle();

    expect(screen.getByText('Un autre type porte déjà ce nom.')).toBeVisible();
    expect(field(NAME).props.accessibilityHint).toBe('Un autre type porte déjà ce nom.');
    expect(announce).toHaveBeenLastCalledWith('Un autre type porte déjà ce nom.');
    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe('/type/new');
    expect(field(NAME).props.value).toBe('Recette');
    expect(field(WHEN).props.value).toBe('Un plat à refaire.');

    // Said of the name refused, not of the next one.
    await type(NAME, 'Recettes');
    expect(screen.queryByText('Un autre type porte déjà ce nom.')).toBeNull();
  });

  test('A type name or sentence too long is refused before sending', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

    await openNew();
    await type(NAME, 'T'.repeat(41));
    expect(screen.getByText('40 caractères au plus.')).toBeVisible();
    expect(field(NAME).props.accessibilityHint).toBe('40 caractères au plus.');
    expect(announce).toHaveBeenLastCalledWith('40 caractères au plus.');
    expect(button('Créer')).toBeDisabled();
    await press(button('Créer'));

    await type(NAME, 'T'.repeat(40));
    await type(WHEN, 'd'.repeat(201));
    expect(screen.queryByText('40 caractères au plus.')).toBeNull();
    expect(screen.getByText('200 caractères au plus.')).toBeVisible();
    expect(field(WHEN).props.accessibilityHint).toBe('200 caractères au plus.');
    expect(announce).toHaveBeenLastCalledWith('200 caractères au plus.');
    expect(button('Créer')).toBeDisabled();
    await press(button('Créer'));

    expect(app.writes.requests).toHaveLength(0);
  });

  test('A type synced from an older server opens without a sentence', async () => {
    const { description: _description, ...older } = tuto;
    await showShelves({ content: { contentTypes: [older as ContentType] } });

    await edit('Tuto');

    expect(field(NAME).props.value).toBe('Tuto');
    expect(field(WHEN).props.value).toBe('');
    expect(button('Enregistrer')).toBeDisabled();
  });
});

describe('The sheet of a category or a type keeps what was typed', () => {
  test.each([
    ['« Annuler »', () => press(button('Annuler'))],
    ['pulling it down', swipeSheetDown],
  ])('Closing a sheet with changes asks first, a new type by %s', async (_name, leave) => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    await openNew();
    await type(NAME, 'Podcast');

    await leave();
    expect(alertsShown()).toEqual([
      expect.objectContaining({ title: 'Abandonner tes changements ?' }),
    ]);
    await pressAlertButton('Continuer');
    expect(app.pathname()).toBe('/type/new');
    expect(field(NAME).props.value).toBe('Podcast');

    await leave();
    expect(alertsShown()).toHaveLength(2);
    await pressAlertButton('Abandonner');
    await settle();
    expect(app.pathname()).toBe('/library');
    expect(app.writes.requests).toHaveLength(0);
  });

  test('Closing a sheet without changes asks nothing', async () => {
    const app = await showShelves({ content: { contentTypes: [podcast] } });

    await edit('Podcast');
    await type(NAME, 'Émission');
    await type(NAME, 'Podcast');
    await press(button('Annuler'));

    expect(alertsShown()).toEqual([]);
    expect(app.pathname()).toBe('/library');
  });

  test('A name refused after the sheet was closed is said', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await openNew();
    await type(NAME, 'Recette');
    await press(button('Créer'));

    // Sent: closing loses nothing, and asks nothing.
    await press(button('Annuler'));
    expect(app.pathname()).toBe('/library');
    expect(alertsShown()).toEqual([]);
    held.release(writeAnswers.problem(409, 'urn:hippo:problem:name-taken', 'Pris.'));
    await settle();

    expect(alertsShown().map(({ title }) => title)).toEqual(['Un autre type porte déjà ce nom.']);
    expect(app.pathname()).toBe('/library');
  });

  test('A refused name brings the sheet back to its top', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    const taken = writeAnswers.problem(409, 'urn:hippo:problem:name-taken', 'Pris.');
    app.writes.answer(taken, taken);
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    // Already a mock in React Native's jest setup: it keeps the calls of the tests before.
    announce.mockClear();
    const timesSaid = () =>
      announce.mock.calls.filter(([text]) => text === 'Un autre type porte déjà ce nom.').length;
    await openNew();
    await setHeaderHeight(60);
    await type(NAME, 'Recette');
    scrollCommands();

    await press(button('Créer'));
    await settle();
    expect(scrollCommands()).toEqual([{ y: -60, animated: true }]);
    expect(timesSaid()).toBe(1);

    // The same name again: said again, not only left there.
    await press(button('Créer'));
    await settle();
    expect(scrollCommands()).toEqual([{ y: -60, animated: true }]);
    expect(timesSaid()).toBe(2);
  });

  test('A creation the server does not know keeps what was typed', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    app.writes.answer(writeAnswers.text(404, '404 page not found'));

    await openNew();
    await type(NAME, 'Podcast');
    await press(button('Créer'));
    await settle();

    expect(alertsShown()).toEqual([
      expect.objectContaining({
        title: 'Hippo a refusé',
        message: 'Le serveur a refusé ce changement (HTTP 404).',
      }),
    ]);
    expect(app.pathname()).toBe('/type/new');
    expect(field(NAME).props.value).toBe('Podcast');
  });

  test('An edition without answer sends its members again', async () => {
    const app = await showShelves({ content: { contentTypes: [podcast] } });
    app.writes.answer(writeAnswers.noAnswer(), writeAnswers.ok(podcast));

    await edit('Podcast');
    await type(NAME, 'Émission');
    await press(button('Enregistrer'));
    await settle();
    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');

    // The server may have renamed it: the name put back is a change to send.
    await type(NAME, 'Podcast');
    expect(button('Enregistrer')).not.toBeDisabled();
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([
      ['PATCH', '/api/content-types/podcast', { name: 'Émission' }],
      ['PATCH', '/api/content-types/podcast', { name: 'Podcast' }],
    ]);
    expect(app.pathname()).toBe('/library');
  });
});

describe('The sheet of a type, opened and closed', () => {
  test('a sync during the edit keeps what was typed', async () => {
    const app = await showShelves({ content: { contentTypes: [podcast] } });
    await edit('Podcast');
    await type(NAME, 'Émission');

    await app.syncs({ contentTypes: [{ ...podcast, description: 'Autre chose.' }] });

    expect(field(NAME).props.value).toBe('Émission');
    expect(field(WHEN).props.value).toBe('Un épisode à écouter.');
  });

  test('a type removed meanwhile is said gone', async () => {
    const app = await showShelves({ content: { contentTypes: [podcast] } });
    app.writes.answer(writeAnswers.problem(404));

    await edit('Podcast');
    await type(NAME, 'Émission');
    await press(button('Enregistrer'));
    await settle();

    expect(alertsShown().at(-1)?.title).toBe("Ce type n'existe plus.");
    expect(app.pathname()).toBe('/library');
  });

  test('a type gone before its sheet opened is said gone', async () => {
    const app = await renderApp({
      content: { contentTypes: [tuto] },
      initialUrl: '/type/edit/podcast',
    });

    expect(app.pathname()).toBe('/type/edit/podcast');
    expect(screen.getByText("Ce type n'existe plus.")).toBeVisible();
    expect(screen.queryByLabelText(NAME)).toBeNull();
    expect(button('Annuler')).toBeVisible();
  });

  test('without network a creation is refused, and the sheet keeps what was typed', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    app.writes.answer(writeAnswers.noAnswer());
    app.server.answer(answers.noAnswer());

    await openNew();
    await type(NAME, 'Podcast');
    await press(button('Créer'));
    await settle();

    expect(alertsShown().at(-1)).toMatchObject({
      title: 'Pas de réseau',
      message: 'Ce changement se fait sur le serveur. Réessaie une fois connecté.',
    });
    expect(app.pathname()).toBe('/type/new');
    expect(field(NAME).props.value).toBe('Podcast');

    await app.syncs({});
    expect(app.writes.requests).toHaveLength(1);
  });

  test('a sync after a creation shows the new type on the shelves', async () => {
    const app = await showShelves({ content: { contentTypes: [tuto] } });
    app.writes.answer(writeAnswers.created(podcast));
    app.server.answer(answers.page(lastPage({ contentTypes: [podcast] }, 'T3')));

    await openNew();
    await type(NAME, 'Podcast');
    await press(button('Créer'));
    await settle();

    expect(row('Podcast')).toBeVisible();
  });

  test('a type whose key is « new » opens its own sheet, not the creation', async () => {
    const app = await showShelves({
      content: { contentTypes: [aContentType('new', 'New', { has_template: false })] },
    });
    app.writes.answer(writeAnswers.ok(aContentType('new', 'Neuf', { has_template: false })));

    await edit('New');
    expect(field(NAME).props.value).toBe('New');
    await type(NAME, 'Neuf');
    await press(button('Enregistrer'));
    await settle();

    expect(sent(app)).toEqual([['PATCH', '/api/content-types/new', { name: 'Neuf' }]]);
  });

  test('the content can be scrolled above the keyboard', async () => {
    await showShelves({ content: { contentTypes: [tuto] } });
    await openNew();
    const paddingBottom = () =>
      (screen.getByTestId('type-form').props.contentContainerStyle as { paddingBottom: number })
        .paddingBottom;

    expect(paddingBottom()).toBe(tokens.spacing.lg);
    await moveKeyboard(336);
    expect(paddingBottom()).toBe(tokens.spacing.lg + 336);
  });

  test('both fields can be touched', async () => {
    await showShelves({ content: { contentTypes: [tuto] } });
    await openNew();

    for (const label of [NAME, WHEN]) {
      expect(styleOf(field(label)).minHeight).toBeGreaterThanOrEqual(44);
    }
  });
});
