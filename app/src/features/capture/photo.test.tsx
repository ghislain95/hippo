// The « Image » form of the Capture sheet (capture-screen, app-capture design D7): the picker, the
// formats, the sizes, and the files it leaves.
import { act, fireEvent, isHiddenFromAccessibility, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Keyboard } from 'react-native';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { cacheFileBytes, cacheFiles, failCopies, putCacheFile } from '@/testing/fakeFileSystem';
import { pickerAnswers } from '@/testing/fakeImagePicker';
import {
  alertsShown,
  press,
  pressAlertButton,
  renderApp,
  settle,
  styleOf,
  swipeSheetDown,
  type App,
} from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  cancelButton,
  CAPTURE_NOTE_FIELD,
  choosePhoto,
  formTab,
  openSheet,
  save,
  saveButton,
  sheetIsOpen,
  typeIn,
} from './__fixtures__/sheet';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const button = (name: string) => screen.getByRole('button', { name });
type Host = ReturnType<typeof button>;
/** These elements in the order they are drawn. */
const hostsOf = (...of: Host[]) => screen.root?.queryAll((node) => of.includes(node)) ?? [];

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

/** The captures queued, with the bytes of their image. */
const queuedImages = async (app: App) =>
  (await app.captures.all()).map((capture) =>
    capture.kind === 'image'
      ? {
          format: capture.format,
          size: capture.size,
          bytes: cacheFileBytes(`captures/${capture.clientId}.${capture.format}`),
        }
      : capture.kind,
  );

describe('An image comes from the photo library, one at a time', () => {
  test('Cancelling the picker offers to choose again', async () => {
    const app = await offlineSheet();
    app.picker.answer(pickerAnswers.cancelled());

    await press(formTab('Image'));

    expect(app.picker.openings).toHaveLength(1);
    expect(button('Choisir une photo')).toBeVisible();
    expect(saveButton()).toBeDisabled();

    await press(button('Choisir une photo'));
    expect(app.picker.openings).toHaveLength(2);
  });

  test('the form that leaves loses the keyboard: nothing more is typed in it', async () => {
    const app = await offlineSheet();
    const dismiss = jest.spyOn(Keyboard, 'dismiss');
    await press(formTab('Note'));
    expect(dismiss).not.toHaveBeenCalled();
    app.picker.answer(pickerAnswers.cancelled());

    await press(formTab('Image'));

    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  test('Another photo replaces the first', async () => {
    const app = await offlineSheet();
    await choosePhoto(app, 'IMG_1.HEIC', new Uint8Array([1, 1]));
    app.picker.answer(pickerAnswers.photo('IMG_2.PNG', new Uint8Array([2, 2, 2])));

    await press(button('Choisir une autre photo'));
    await save();

    expect(await queuedImages(app)).toEqual([
      { format: 'png', size: 3, bytes: new Uint8Array([2, 2, 2]) },
    ]);
  });

  test('cancelling the picker keeps the photo chosen before, which is not asked again', async () => {
    const app = await offlineSheet();
    await choosePhoto(app, 'IMG_1.HEIC');

    await press(button('Choisir une autre photo'));
    await press(formTab('Lien'));
    await press(formTab('Image'));

    expect(app.picker.openings).toHaveLength(2);
    expect(button('Choisir une autre photo')).toBeVisible();
    expect(saveButton()).toBeEnabled();
  });

  test('A photo that cannot be read is said', async () => {
    const app = await offlineSheet();
    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    app.picker.answer(pickerAnswers.unreadable());

    await press(formTab('Image'));

    const text = 'Photo illisible. Choisis-en une autre.';
    expect(screen.getByText(text)).toBeVisible();
    expect(announced).toHaveBeenCalledWith(text);
    expect(saveButton()).toBeDisabled();
    expect(button('Choisir une photo')).toBeVisible();
  });

  test('A photo that cannot be read leaves the one chosen before', async () => {
    const app = await offlineSheet();
    await choosePhoto(app, 'IMG_1.HEIC', new Uint8Array([4, 2]));
    app.picker.answer(pickerAnswers.unreadable());

    await press(button('Choisir une autre photo'));

    expect(screen.getByText('Photo illisible. Choisis-en une autre.')).toBeVisible();
    expect(screen.getByText('Image · HEIC · 0,1 Mo')).toBeVisible();
    await save();
    expect(await queuedImages(app)).toEqual([
      { format: 'heic', size: 2, bytes: new Uint8Array([4, 2]) },
    ]);
  });

  test('the choice of a photo is disabled while the capture is being kept', async () => {
    const app = await offlineSheet();
    await choosePhoto(app, 'a.png');
    let free: () => void = () => undefined;
    const busy = app.queueDb.write(() => new Promise<void>((resolve) => (free = resolve)));

    await fireEvent.press(saveButton());

    expect(button('Choisir une autre photo')).toBeDisabled();
    await act(async () => {
      free();
      await busy;
    });
    await settle();
    expect(sheetIsOpen(app)).toBe(false);
  });
});

describe('The photo chosen is shown whole', () => {
  test('A tall screenshot is seen whole', async () => {
    const app = await offlineSheet();

    await choosePhoto(app, 'capture.png', new Uint8Array(400_000));

    const preview = screen.getByTestId('photo-preview', { includeHiddenElements: true });
    // Its frame is as wide as the card and as high as the token, the whole photo drawn inside.
    expect(preview.props.resizeMode).toBe('contain');
    expect(styleOf(preview)).toMatchObject({ width: '100%', height: tokens.sizes.photoPreview });
    expect(preview.props.source).toEqual({ uri: expect.stringMatching(/ImagePicker.*png$/) });
    // Above its format and its size, which are all VoiceOver reads of it.
    const caption = screen.getByText('Image · PNG · 0,4 Mo');
    expect(caption).toBeVisible();
    const inOrder = hostsOf(preview, caption);
    expect(inOrder).toEqual([preview, caption]);
    expect(isHiddenFromAccessibility(preview)).toBe(true);
  });
});

describe('The original image is kept, in four formats', () => {
  test('A HEIC photo is kept as it is', async () => {
    const app = await offlineSheet();
    const bytes = new Uint8Array(2_500_000).fill(7);

    await choosePhoto(app, 'IMG_1.HEIC', bytes);

    expect(screen.getByText('Image · HEIC · 2,4 Mo')).toBeVisible();
    expect(screen.getByText("Envoyée telle quelle, l'original.")).toBeVisible();
    // Neither a smaller quality nor a converted representation is asked to iOS.
    expect(app.picker.openings).toEqual([
      { mediaTypes: 'images', quality: 1, preferredAssetRepresentationMode: 'current' },
    ]);
    await save();
    const [image] = await queuedImages(app);
    expect(image).toMatchObject({ format: 'heic', size: 2_500_000 });
    const kept = (image as { bytes: Uint8Array }).bytes;
    expect(kept.every((byte, at) => byte === bytes[at])).toBe(true);
  });

  test('A GIF is refused', async () => {
    const app = await offlineSheet();

    await choosePhoto(app, 'drôle.gif');

    expect(
      screen.getByText(
        'Format non pris en charge : GIF. Hippo garde les photos JPEG, PNG, HEIC et WebP.',
      ),
    ).toBeVisible();
    expect(saveButton()).toBeDisabled();
    expect(button('Choisir une autre photo')).toBeVisible();
  });
});

describe('Sizes are checked before anything is queued', () => {
  const LIMIT = 20_971_520;

  test('An image of exactly 20 MB can be saved', async () => {
    const app = await offlineSheet();

    await choosePhoto(app, 'a.png', new Uint8Array(LIMIT));

    expect(screen.getByText('Image · PNG · 20,0 Mo')).toBeVisible();
    expect(saveButton()).toBeEnabled();
  });

  test('An image one byte over 20 MB is refused', async () => {
    const app = await offlineSheet();

    await choosePhoto(app, 'a.png', new Uint8Array(LIMIT + 1));

    expect(screen.getByText('Image trop lourde : 20 Mo au plus.')).toBeVisible();
    expect(screen.getByText('Image · PNG · 20,1 Mo')).toBeVisible();
    expect(saveButton()).toBeDisabled();
  });

  test("An image and its note over the server's limit are refused together", async () => {
    const app = await offlineSheet();
    await choosePhoto(app, 'a.png', new Uint8Array(LIMIT));

    await typeIn(CAPTURE_NOTE_FIELD, 'a'.repeat(1_048_576));

    expect(screen.getByText(/^Texte trop long/)).toBeVisible();
    expect(saveButton()).toBeDisabled();
    await typeIn(CAPTURE_NOTE_FIELD, 'Le marché');
    expect(saveButton()).toBeEnabled();
  });
});

describe('A photo chosen and not saved leaves no file', () => {
  test('An abandoned photo leaves no file', async () => {
    const app = await offlineSheet();
    await choosePhoto(app, 'a.png');
    expect(cacheFiles()).toHaveLength(1);

    await press(cancelButton());
    await pressAlertButton('Abandonner');

    expect(sheetIsOpen(app)).toBe(false);
    expect(cacheFiles()).toEqual([]);
  });

  test('a photo given once the sheet is closed leaves no file either', async () => {
    const app = await offlineSheet();
    // iOS downloads the photo from iCloud once the picker is closed.
    let give: () => void = () => undefined;
    jest.spyOn(app.picker, 'open').mockImplementation(
      () =>
        new Promise((resolve) => {
          give = () => {
            const uri = putCacheFile('ImagePicker/late.png', new Uint8Array([1]));
            const asset = { uri, width: 1, height: 1, fileName: 'late.png', fileSize: 1 };
            resolve({ canceled: false, assets: [asset] });
          };
        }),
    );
    await press(formTab('Image'));
    expect(screen.getByText('Chargement de la photo…')).toBeVisible();
    expect(saveButton()).toBeDisabled();

    await swipeSheetDown();
    expect(sheetIsOpen(app)).toBe(false);
    await act(async () => give());
    await settle();

    expect(cacheFiles()).toEqual([]);
  });

  test('a photo that cannot be kept stays in the sheet, and can be saved again', async () => {
    const app = await offlineSheet();
    await choosePhoto(app, 'a.png', new Uint8Array([4, 2]));
    failCopies(true);
    await save();
    expect(alertsShown().map(({ title }) => title)).toEqual(['Enregistrement impossible']);

    failCopies(false);
    await save();

    expect(sheetIsOpen(app)).toBe(false);
    expect(await queuedImages(app)).toEqual([
      { format: 'png', size: 2, bytes: new Uint8Array([4, 2]) },
    ]);
    // The queue's copy alone.
    expect(cacheFiles()).toEqual([expect.stringMatching(/^captures\/\w{26}\.png$/)]);
  });
});
