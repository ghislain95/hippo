// A passage of a fiche touched, written and kept as a user does (fiche-passages), on the app's real routes.
// Imported by tests only.
import { fireEvent, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, TextInput, type TextInputProps } from 'react-native';

import { button, openTitled } from '@/features/fiche/__fixtures__/titleChange';
import type { Item } from '@/features/offline/__fixtures__/builders';
import type { Passage, PassageEdit } from '@/features/offline/passages';
import { press, type App } from '@/testing/renderApp';

const hidden = { includeHiddenElements: true };

/** The fiche of an item, in what the layer hides or not. */
export const openPassages = (fiche: unknown, overrides: Partial<Item> = {}) =>
  openTitled({ fiche: fiche as Item['fiche'], ...overrides });

export const template = () => within(screen.getByTestId('fiche-template', hidden));
/** The view of the passage that reads `text`: what VoiceOver goes to. */
export function passage(text: string | RegExp) {
  let view = template().getByText(text, hidden).parent;
  while (view !== null && view.props.accessibilityActions === undefined) {
    view = view.parent;
  }
  if (view === null) {
    throw new Error(`${String(text)} is no passage`);
  }
  return view;
}

/** Touches a text of the fiche, as a finger does. */
export const touch = (text: string | RegExp) => press(template().getByText(text, hidden));

export async function startWritingOn(text: string | RegExp): Promise<void> {
  await touch(text);
  await press(button('Modifier'));
}

export const fieldOf = (label = 'Passage') => screen.queryByLabelText(label);
export const typeIn = (text: string, label?: string) => fireEvent.changeText(fieldOf(label)!, text);

/** Types it over a passage, then keeps it. */
export async function rewrite(from: string | RegExp, to: string): Promise<void> {
  await startWritingOn(from);
  await typeIn(to);
  await press(button("C'est bon"));
}

/** Writes an annotation on a passage that has none, then keeps it. */
export async function annotate(from: string | RegExp, text: string): Promise<void> {
  await touch(from);
  await press(button('Annoter'));
  await typeIn(text, 'Annotation');
  await press(button("C'est bon"));
}

/** Writes a passage after another one, then keeps it. */
export async function addAfter(from: string | RegExp, text: string): Promise<void> {
  await touch(from);
  await press(button('Ajouter'));
  await typeIn(text);
  await press(button("C'est bon"));
}

/** The annotations read under the passages of the fiche. */
export const annotations = () => template().queryAllByTestId('passage-note', hidden);
export function annotation(text: string | RegExp) {
  const found = annotations().find((each) => within(each).queryByText(text, hidden) !== null);
  if (found === undefined) {
    throw new Error(`${String(text)} is no annotation`);
  }
  return found;
}

export const removedLines = () => template().queryAllByLabelText('Passage retiré', hidden);
export const marks = () =>
  template().queryAllByRole('button', { name: 'Modifié par toi', ...hidden });

/** What waits to be sent of the passages, in order. */
export const passagesWritten = async (app: App): Promise<PassageEdit[]> =>
  (await app.queue.pending())
    .filter(({ kind }) => kind === 'passage')
    .map(({ body }) => body as PassageEdit);

/** Each record that waits, without what differs at each run. */
export const recordsWritten = async (app: App) =>
  (await passagesWritten(app)).map(({ passage: record }) => {
    const { id: _, ...rest } = record as Passage;
    return rest;
  });

/** The actions of the view VoiceOver was last sent to: those of no other one are the same object. */
export function focusedActions(): unknown {
  const [view, event] = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.at(-1)!;
  expect(event).toBe('focus');
  return (view as unknown as { props: Record<string, unknown> }).props.accessibilityActions;
}

/** The names of the fields that were given the keyboard, in order. */
export const focusedFields = () =>
  (TextInput as unknown as { prototype: { focus: jest.Mock } }).prototype.focus.mock.contexts.map(
    (field) => (field as { props: TextInputProps }).props.accessibilityLabel,
  );
/** To call before each test that reads it: jest keeps one for all the fields. */
export const forgetFocusedFields = () =>
  (TextInput as unknown as { prototype: { focus: jest.Mock } }).prototype.focus.mockClear();
