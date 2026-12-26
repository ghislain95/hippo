// The four starters under a capture note, on the real sheet (capture-screen, capture-note design D22).
// What each one adds is in starters.test.ts.
import { fireEvent, screen } from 'expo-router/testing-library';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { watchFields } from '@/testing/fieldCommands';
import { press, renderApp, type App } from '@/testing/renderApp';

import {
  CAPTURE_NOTE_FIELD,
  choosePhoto,
  field,
  formTab,
  openSheet,
  privateSwitch,
  save,
  saveButton,
  turnPrivateOn,
  typeIn,
  URL_FIELD,
} from './__fixtures__/sheet';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const LABELS = ['Cherche…', 'Compare avec…', 'Surtout…', 'Sans…'];

async function offlineSheet(): Promise<App> {
  const app = await renderApp({
    content: {},
    writes: (writes) => {
      writes.networkOff = true;
    },
  });
  await openSheet();
  return app;
}

const starter = (name: string) => screen.getByRole('button', { name });
const shownStarters = () =>
  LABELS.filter((name) => screen.queryByRole('button', { name }) !== null);

describe('Four starters help to write the capture note', () => {
  test('A starter begins the note', async () => {
    await offlineSheet();
    expect(shownStarters()).toEqual(LABELS);
    const asked = watchFields();

    await press(starter('Compare avec…'));

    expect(field(CAPTURE_NOTE_FIELD)).toHaveDisplayValue('Compare avec ');
    // The cursor after the space, wherever it was: what follows is typed there.
    expect(asked).toEqual([
      { command: 'focus', field: CAPTURE_NOTE_FIELD },
      { command: 'select', field: CAPTURE_NOTE_FIELD, range: [13, 13] },
    ]);
  });

  test('A starter goes on a new line', async () => {
    const app = await offlineSheet();
    await choosePhoto(app, 'IMG_0001.HEIC');
    await typeIn(CAPTURE_NOTE_FIELD, 'pour le salon');
    const asked = watchFields();

    await press(starter('Cherche…'));

    expect(field(CAPTURE_NOTE_FIELD)).toHaveDisplayValue('pour le salon\nCherche ');
    expect(asked.at(-1)).toEqual({
      command: 'select',
      field: CAPTURE_NOTE_FIELD,
      range: [22, 22],
    });
  });

  test('the note stays free, and is captured as it is written', async () => {
    const app = await offlineSheet();
    await typeIn(URL_FIELD, 'https://example.com/a');
    const asked = watchFields();
    await press(starter('Sans…'));
    const commands = asked.length;

    // Typed, it does not move the cursor any more, the text of the starter found again included.
    for (const note of ['Sans le', 'Sans ', 'Sans le bootcamp']) {
      await typeIn(CAPTURE_NOTE_FIELD, note);
    }
    expect(asked).toHaveLength(commands);
    await save();

    expect((await app.captures.all()).map(({ body }) => body)).toEqual([
      expect.objectContaining({ user_note: 'Sans le bootcamp' }),
    ]);
  });

  test.each(['Lien', 'Image'] as const)(
    'A private capture offers no starter (« %s »)',
    async (form) => {
      const app = await offlineSheet();
      if (form === 'Image') {
        await choosePhoto(app, 'IMG_0001.HEIC');
      }
      await typeIn(CAPTURE_NOTE_FIELD, 'Cherche le prix');
      expect(shownStarters()).toEqual(LABELS);
      const hint = field(CAPTURE_NOTE_FIELD).props.placeholder;
      expect(hint).toMatch(/^Pourquoi tu l[ea] gardes \? L'IA en tient compte dans la fiche\.$/);

      await turnPrivateOn();
      expect(shownStarters()).toEqual([]);
      // No AI reads it (RG-12): nothing says that one does.
      expect(field(CAPTURE_NOTE_FIELD).props.placeholder).toBe(hint.split(' L')[0]);
      expect(field(CAPTURE_NOTE_FIELD)).toHaveDisplayValue('Cherche le prix');

      await fireEvent(privateSwitch(), 'valueChange', false);
      expect(shownStarters()).toEqual(LABELS);
      expect(field(CAPTURE_NOTE_FIELD)).toHaveDisplayValue('Cherche le prix');
    },
  );

  test('A note offers no starter', async () => {
    await offlineSheet();

    await press(formTab('Note'));

    expect(shownStarters()).toEqual([]);
  });

  test('a starter alone does not make a link to save', async () => {
    await offlineSheet();
    watchFields();

    await press(starter('Cherche…'));

    expect(saveButton()).toBeDisabled();
  });
});
