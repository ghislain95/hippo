// What a user does in the Capture sheet, on the real routes (`renderApp`).
import { fireEvent, screen } from 'expo-router/testing-library';

import { pickerAnswers } from '@/testing/fakeImagePicker';
import { inTab, press, settle, within, type App, type TabName } from '@/testing/renderApp';

export const URL_FIELD = 'Adresse du lien';
export const NOTE_FIELD = 'Texte de la note';
export const CAPTURE_NOTE_FIELD = 'Note (facultative)';

export async function openSheet(tab: TabName = 'today'): Promise<void> {
  await press(inTab(tab).getByRole('button', { name: 'Capturer' }));
}

/** Whether the sheet is shown above the tabs. */
export const sheetIsOpen = (app: App) => app.pathname() === '/capture';

export const saveButton = () => screen.getByRole('button', { name: 'Enregistrer' });
export const cancelButton = () => screen.getByRole('button', { name: 'Annuler' });
export const formTab = (name: 'Lien' | 'Note' | 'Image') => screen.getByRole('tab', { name });
export const field = (label: string) => screen.getByLabelText(label);
export const privateSwitch = () => screen.getByRole('switch', { name: 'Privé' });

export async function typeIn(label: string, text: string): Promise<void> {
  await fireEvent.changeText(field(label), text);
  // An error under a field unfolds.
  await settle(0);
}

export async function turnPrivateOn(): Promise<void> {
  await fireEvent(privateSwitch(), 'valueChange', true);
}

/** « Image », the photo `name` of the library being chosen in the picker. */
export async function choosePhoto(app: App, name: string, bytes?: Uint8Array): Promise<void> {
  app.picker.answer(pickerAnswers.photo(name, bytes));
  await press(formTab('Image'));
}

/** « Enregistrer », then what follows: the sheet closes and the replay runs. */
export async function save(): Promise<void> {
  await press(saveButton());
  await settle();
}

type Options = { userNote?: string; isPrivate?: boolean };

/** Captures a link from a tab, from the opening of the sheet to its closing. */
export async function captureLink(
  url: string,
  { userNote, isPrivate = false }: Options = {},
): Promise<void> {
  await openSheet();
  await typeIn(URL_FIELD, url);
  if (userNote !== undefined) {
    await typeIn(CAPTURE_NOTE_FIELD, userNote);
  }
  await saveAs(isPrivate);
}

export async function captureNote(
  note: string,
  { isPrivate = false }: Pick<Options, 'isPrivate'> = {},
): Promise<void> {
  await openSheet();
  await press(formTab('Note'));
  await typeIn(NOTE_FIELD, note);
  await saveAs(isPrivate);
}

export async function captureImage(app: App, name: string, bytes?: Uint8Array): Promise<void> {
  await openSheet();
  await choosePhoto(app, name, bytes);
  await saveAs(false);
}

async function saveAs(isPrivate: boolean): Promise<void> {
  if (isPrivate) {
    await turnPrivateOn();
  }
  await save();
}

/** The block « À envoyer » of a tab. */
export const block = (tab: TabName = 'today') => within(inTab(tab).getByTestId('to-send'));

/** The lines of the block, as VoiceOver reads them, in order. */
export function lines(tab: TabName = 'today'): string[] {
  return block(tab)
    .getAllByTestId('to-send-line')
    .map((line) => String(line.props.accessibilityLabel));
}

/** The only line of the block. */
export const onlyLine = (tab: TabName = 'today') => block(tab).getByTestId('to-send-line');

/** The bodies of the captures the server received, in order. */
export const received = (app: App) =>
  app.writes.requests.filter(({ path }) => path === '/api/items').map(({ body }) => body);
