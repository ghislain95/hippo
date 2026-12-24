// The Capture sheet on the real routes (capture-screen, app-capture design D11): its three forms,
// what it captures, and how it closes. The photos are in photo.test.tsx.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, StyleSheet } from 'react-native';

import { faultyDb } from '@/features/offline/__fixtures__/faultyDb';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import {
  alertsShown,
  clipboardReads,
  fillClipboard,
  inTab,
  moveKeyboard,
  press,
  pressAlertButton,
  renderApp,
  scrollCommands,
  settle,
  swipeSheetDown,
  type App,
  type AppOptions,
} from '@/testing/renderApp';
import { symbolsOf } from '@/ui/__fixtures__/state';

import {
  cancelButton,
  CAPTURE_NOTE_FIELD,
  captureNote,
  field,
  formTab,
  lines,
  NOTE_FIELD,
  openSheet,
  privateSwitch,
  save,
  saveButton,
  sheetIsOpen,
  turnPrivateOn,
  typeIn,
  URL_FIELD,
} from './__fixtures__/sheet';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const LINK = 'https://example.com/a';
const NOT_A_LINK = "Ce n'est pas un lien web.";

/** The sheet opened in an app whose server does not answer the captures. */
async function offlineSheet(options: AppOptions = {}): Promise<App> {
  const app = await renderApp({
    content: {},
    writes: (writes) => {
      writes.networkOff = true;
    },
    ...options,
  });
  await openSheet();
  return app;
}

/** What the queue holds of its captures. */
const queued = async (app: App) =>
  (await app.captures.all()).map(({ kind, body }) => ({ kind, body }));

describe('The sheet captures one link, one note or one image', () => {
  test('The sheet opens on Lien', async () => {
    const app = await offlineSheet();

    expect(sheetIsOpen(app)).toBe(true);
    expect(formTab('Lien')).toBeSelected();
    expect(formTab('Note')).not.toBeSelected();
    expect(field(URL_FIELD)).toHaveDisplayValue('');
    expect(screen.queryByText(NOT_A_LINK)).toBeNull();
    expect(saveButton()).toBeDisabled();
  });

  test('Changing form keeps what was typed and captures the visible form', async () => {
    const app = await offlineSheet();
    await typeIn(URL_FIELD, LINK);

    await press(formTab('Note'));
    await typeIn(NOTE_FIELD, 'Idée');
    await press(formTab('Lien'));
    expect(field(URL_FIELD)).toHaveDisplayValue(LINK);
    await press(formTab('Note'));
    expect(field(NOTE_FIELD)).toHaveDisplayValue('Idée');
    await save();

    expect(await queued(app)).toEqual([
      {
        kind: 'note',
        body: {
          note: 'Idée',
          is_private: false,
          client_id: expect.any(String),
          source: 'manual',
        },
      },
    ]);
  });
});

describe('The sheet is told by its icons', () => {
  test('each form has the icon its line has in « À envoyer », and « Privé » its lock', async () => {
    await offlineSheet();
    const forms = (['Lien', 'Note', 'Image'] as const).map((name) => symbolsOf(formTab(name)));
    expect(forms).toEqual([['link'], ['note.text'], ['photo']]);
    // Beside its name, which the switch alone reads.
    expect(symbolsOf(privateSwitch().parent!)).toEqual(['lock.fill']);
  });
});

describe('A link must be an http or https URL', () => {
  test('A text that is not a web link cannot be saved', async () => {
    const app = await offlineSheet();
    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

    await typeIn(URL_FIELD, 'ftp://example.com');
    expect(screen.getByText(NOT_A_LINK)).toBeVisible();
    expect(announced).toHaveBeenLastCalledWith(NOT_A_LINK);
    expect(saveButton()).toBeDisabled();

    await typeIn(URL_FIELD, '');
    expect(screen.queryByText(NOT_A_LINK)).toBeNull();

    for (const text of ['pas un lien', 'https://example.com/100%']) {
      await typeIn(URL_FIELD, text);
      expect(screen.getByText(NOT_A_LINK)).toBeVisible();
      expect(saveButton()).toBeDisabled();
    }
    await press(saveButton());
    expect(await queued(app)).toEqual([]);
  });

  test('Spaces around a link are removed', async () => {
    const app = await offlineSheet();

    await typeIn(URL_FIELD, ` ${LINK} `);
    await save();

    expect(await queued(app)).toMatchObject([{ kind: 'link', body: { url: LINK } }]);
  });
});

describe('« Coller » fills the link from the clipboard', () => {
  const paste = () => press(screen.getByRole('button', { name: 'Coller' }));

  test('A copied link is pasted', async () => {
    await offlineSheet();
    fillClipboard(` ${LINK}\n`);

    await paste();

    expect(field(URL_FIELD)).toHaveDisplayValue(LINK);
    expect(saveButton()).toBeEnabled();
  });

  test.each([
    ['An empty clipboard changes nothing', ''],
    ['a clipboard iOS refuses to give changes nothing', new Error('marker')],
  ])('%s', async (_, content) => {
    await offlineSheet();
    await typeIn(URL_FIELD, LINK);
    fillClipboard(content);

    await paste();

    expect(field(URL_FIELD)).toHaveDisplayValue(LINK);
    expect(saveButton()).toBeEnabled();
  });
});

describe('« Coller » reads one content of the clipboard at most', () => {
  test.each([
    ['A URL alone is pasted too', { url: LINK }, LINK],
    ['a text is pasted', `${LINK}?texte`, `${LINK}?texte`],
  ])('%s', async (_, content, pasted) => {
    await offlineSheet();
    fillClipboard(content);

    await press(screen.getByRole('button', { name: 'Coller' }));

    expect(field(URL_FIELD)).toHaveDisplayValue(pasted);
    expect(clipboardReads()).toBe(1);
  });

  test('an empty clipboard is not read at all', async () => {
    await offlineSheet();
    await press(screen.getByRole('button', { name: 'Coller' }));
    expect(clipboardReads()).toBe(0);
  });
});

describe('the room of the keyboard', () => {
  test('what the keyboard covers can be scrolled above it, the content staying in place', async () => {
    await offlineSheet();
    const scroll = () => screen.getByTestId('capture-scroll').props;
    const bottom = () => Number(StyleSheet.flatten(scroll().contentContainerStyle).paddingBottom);
    const atRest = bottom();
    scrollCommands();

    await moveKeyboard(336);
    expect(bottom()).toBe(atRest + 336);
    await moveKeyboard(0);
    expect(bottom()).toBe(atRest);

    // React Native's own adjustment moves the content under the header.
    expect(scroll().automaticallyAdjustKeyboardInsets).toBeFalsy();
    expect(scrollCommands()).toEqual([]);
  });
});

describe('A note is its text, without a capture note', () => {
  test('A blank note cannot be saved', async () => {
    await offlineSheet();
    await press(formTab('Note'));
    expect(screen.queryByLabelText(CAPTURE_NOTE_FIELD)).toBeNull();

    await typeIn(NOTE_FIELD, ' \n\n ');
    expect(saveButton()).toBeDisabled();

    await typeIn(NOTE_FIELD, ' \n Idée');
    expect(saveButton()).toBeEnabled();
  });
});

describe('A link and an image take an optional capture note', () => {
  test('A blank capture note is left out', async () => {
    const app = await offlineSheet();
    await typeIn(URL_FIELD, LINK);
    await typeIn(CAPTURE_NOTE_FIELD, '  ');
    await save();

    const [capture] = await queued(app);
    expect(capture?.body).toEqual({
      url: LINK,
      is_private: false,
      client_id: expect.any(String),
      source: 'manual',
    });
  });
});

describe('Privé is off at each capture', () => {
  test('Privé is off again at the next capture', async () => {
    const app = await renderApp({
      content: {},
      writes: (writes) => {
        writes.networkOff = true;
      },
    });
    await captureNote('Idée', { isPrivate: true });

    await openSheet();

    expect(privateSwitch()).not.toBeChecked();
    expect(
      screen.getByText("Un élément privé attend dans À trier et n'est jamais envoyé à l'IA."),
    ).toBeVisible();
    expect(await queued(app)).toMatchObject([{ body: { note: 'Idée', is_private: true } }]);
  });
});

describe('Sizes are checked before anything is queued', () => {
  test('A note over 1 MB is refused', async () => {
    const app = await offlineSheet();
    await press(formTab('Note'));

    await typeIn(NOTE_FIELD, 'é'.repeat(550_000));

    expect(screen.getByText('Texte trop long : 1,1 Mo, 1 Mo au plus.')).toBeVisible();
    expect(saveButton()).toBeDisabled();
    expect(await queued(app)).toEqual([]);
  });
});

describe('« Enregistrer » closes the sheet at once', () => {
  test('A capture without network closes the sheet', async () => {
    const app = await offlineSheet();
    await typeIn(URL_FIELD, LINK);
    // The queue is busy: the second press comes before the capture is kept.
    let free: () => void = () => undefined;
    const busy = app.queueDb.write(() => new Promise<void>((resolve) => (free = resolve)));
    const button = saveButton();
    await fireEvent.press(button);
    expect(sheetIsOpen(app)).toBe(true);
    await fireEvent.press(button);

    await act(async () => {
      free();
      await busy;
    });
    await settle();

    expect(sheetIsOpen(app)).toBe(false);
    expect(inTab('today').getByText('À envoyer · 1')).toBeVisible();
    expect(lines()).toEqual(['Lien, example.com/a, Pas encore envoyée · 10:00']);
    expect(alertsShown()).toEqual([]);
  });

  test('A capture that cannot be kept is said', async () => {
    let refuses = false;
    const app = await offlineSheet({
      openQueue: async (queue) => {
        const { db, faults } = faultyDb(queue);
        faults.beforeWrite = () => {
          if (refuses) {
            throw new Error('marker');
          }
        };
        return db;
      },
    });
    app.writes.networkOff = false;
    await typeIn(URL_FIELD, LINK);
    await typeIn(CAPTURE_NOTE_FIELD, 'à tester');
    refuses = true;
    await save();

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(sheetIsOpen(app)).toBe(true);
    expect(field(URL_FIELD)).toHaveDisplayValue(LINK);
    expect(field(CAPTURE_NOTE_FIELD)).toHaveDisplayValue('à tester');
    expect(app.writes.requests).toEqual([]);

    // Room again: the same capture can be saved.
    refuses = false;
    await pressAlertButton('OK');
    await save();
    expect(sheetIsOpen(app)).toBe(false);
    expect(await queued(app)).toHaveLength(1);
  });

  test('Nothing can be changed while the capture is being kept', async () => {
    let end: () => void = () => undefined;
    let held: Promise<void> | null = null;
    const app = await offlineSheet({
      openQueue: async (queue) => ({
        ...queue,
        write: async (task) => {
          if (held !== null) {
            await held;
            throw new Error('marker');
          }
          return queue.write(task);
        },
      }),
    });
    await typeIn(URL_FIELD, LINK);
    await typeIn(CAPTURE_NOTE_FIELD, 'à tester');
    fillClipboard('https://example.com/b');
    const controls = () => [
      saveButton(),
      cancelButton(),
      formTab('Lien'),
      formTab('Note'),
      formTab('Image'),
      field(URL_FIELD),
      field(CAPTURE_NOTE_FIELD),
      screen.getByRole('button', { name: 'Coller' }),
      privateSwitch(),
    ];
    held = new Promise((resolve) => (end = resolve));

    await fireEvent.press(saveButton());

    controls().forEach((control) => expect(control).toBeDisabled());
    await act(async () => end());
    await settle();
    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    controls().forEach((control) => expect(control).toBeEnabled());
    expect(field(URL_FIELD)).toHaveDisplayValue(LINK);
    expect(field(CAPTURE_NOTE_FIELD)).toHaveDisplayValue('à tester');
    expect(privateSwitch()).not.toBeChecked();

    // What is changed then is what is captured.
    held = null;
    await turnPrivateOn();
    await save();
    expect(await queued(app)).toMatchObject([{ body: { url: LINK, is_private: true } }]);
  });

  test('what comes between the press and the disabled controls is not shown as captured', async () => {
    const app = await offlineSheet();
    await typeIn(URL_FIELD, LINK);
    const turnOn = privateSwitch().props.onValueChange ?? privateSwitch().props.onChange;
    let free: () => void = () => undefined;
    const busy = app.queueDb.write(() => new Promise<void>((resolve) => (free = resolve)));
    const button = saveButton();
    await act(async () => {
      button.props.onClick();
      turnOn({ nativeEvent: { value: true } });
    });

    expect(privateSwitch()).not.toBeChecked();
    await act(async () => {
      free();
      await busy;
    });
    await settle();
    expect(await queued(app)).toMatchObject([{ body: { is_private: false } }]);
  });

  test('the sheet says so too when the queue cannot be opened', async () => {
    const app = await offlineSheet({ openDb: async () => null });
    await typeIn(URL_FIELD, LINK);
    await save();

    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);
    expect(sheetIsOpen(app)).toBe(true);
    expect(field(URL_FIELD)).toHaveDisplayValue(LINK);
  });
});

describe('A started capture is not lost by a slip', () => {
  const QUESTION = 'Abandonner la capture ?';
  const asked = () => alertsShown().filter(({ title }) => title === QUESTION).length;

  test('Annuler asks before dropping what was typed', async () => {
    const app = await offlineSheet();
    await press(formTab('Note'));
    await typeIn(NOTE_FIELD, 'Idée');

    await press(cancelButton());
    expect(alertsShown()).toMatchObject([
      { title: QUESTION, buttons: [{ text: 'Continuer' }, { text: 'Abandonner' }] },
    ]);
    await pressAlertButton('Continuer');
    expect(sheetIsOpen(app)).toBe(true);
    expect(field(NOTE_FIELD)).toHaveDisplayValue('Idée');

    await press(cancelButton());
    expect(asked()).toBe(2);
    await pressAlertButton('Abandonner');
    expect(sheetIsOpen(app)).toBe(false);
    expect(await queued(app)).toEqual([]);

    // Nothing of it is left in the next sheet.
    await openSheet();
    await press(formTab('Note'));
    expect(field(NOTE_FIELD)).toHaveDisplayValue('');
  });

  test('An empty sheet closes at once', async () => {
    const app = await offlineSheet();
    await turnPrivateOn();

    await press(cancelButton());

    expect(sheetIsOpen(app)).toBe(false);
    expect(alertsShown()).toEqual([]);
  });

  test('a swipe down asks too, once, whatever the form shown', async () => {
    const app = await offlineSheet();
    await typeIn(CAPTURE_NOTE_FIELD, 'à tester');
    await press(formTab('Note'));

    await swipeSheetDown();
    await swipeSheetDown();
    expect(sheetIsOpen(app)).toBe(true);
    expect(asked()).toBe(1);

    await pressAlertButton('Continuer');
    await swipeSheetDown();
    expect(asked()).toBe(2);
    await pressAlertButton('Abandonner');
    expect(sheetIsOpen(app)).toBe(false);
  });

  test('a swipe down while the capture is being kept asks nothing', async () => {
    const app = await offlineSheet();
    await typeIn(URL_FIELD, LINK);
    let free: () => void = () => undefined;
    const busy = app.queueDb.write(() => new Promise<void>((resolve) => (free = resolve)));
    await fireEvent.press(saveButton());

    await swipeSheetDown();
    expect(alertsShown()).toEqual([]);
    await act(async () => {
      free();
      await busy;
    });
    await settle();

    expect(sheetIsOpen(app)).toBe(false);
    expect(await queued(app)).toHaveLength(1);
  });

  test('a swipe down closes an empty sheet at once', async () => {
    const app = await offlineSheet();

    await swipeSheetDown();

    expect(sheetIsOpen(app)).toBe(false);
    expect(alertsShown()).toEqual([]);
  });
});
