// The card of a category (category-card), on the app's real routes, and what a finger or VoiceOver
// finds in it. Imported by tests only.
import { fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { press, settle, styleOf, within } from '@/testing/renderApp';

import { shelves } from './shelves';

export const quoted = (name: string) => `«${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}»`;
export const createLabel = (name: string) => `Créer ${quoted(name)}`;
export const takenHere = (name: string) => `${quoted(name)} existe déjà ici`;

/** A button of the card, by what it says. */
export const button = (name: string | RegExp) => screen.getByRole('button', { name });
export const selected = (name: string) =>
  screen.queryByRole('button', { name, selected: true }) !== null;

/** The one button at the bottom of the card: what it says, and whether it answers. */
export const action = () => within(screen.getByTestId('card-bar')).getByRole('button');
export const actionLabel = () =>
  within(action())
    .getAllByText(/./)
    .map((text) => String(text.props.children))
    .join('');
export async function pressAction(): Promise<void> {
  await press(action());
  await settle();
}

export type FieldName = 'Nom' | 'Description (facultative)' | 'Chercher dans tes catégories';
export const field = (label: FieldName) => screen.getByLabelText(label);
export async function type(label: FieldName, text: string): Promise<void> {
  await fireEvent.changeText(field(label), text);
  await settle(50);
}

/** What the coloured header says above the name, and shows. */
export const path = () => String(screen.getByTestId('card-path').props.children);
export const fill = () =>
  styleOf(screen.getByTestId('card-fill', { includeHiddenElements: true })).backgroundColor;
export const headerSymbol = () => {
  const [symbol] = button("Changer la couleur et l'icône").queryAll((node) =>
    /SymbolModule/.test(node.type),
  );
  return symbol?.props.name;
};

export const tab = (name: string) => screen.getByRole('tab', { name });
export const openTab = (name: 'Où la mettre' | 'Couleur et icône') => press(tab(name));
export const shownTab = () =>
  ['Où la mettre', 'Couleur et icône'].filter(
    (name) => tab(name).props.accessibilityState.selected,
  );

const isRow = (id: unknown) => id === 'card-place' || id === 'card-self';
/** What VoiceOver reads of the rows of the tree, in order. */
export const rows = () =>
  screen
    .getByTestId('category-card')
    .queryAll((node) => isRow(node.props.testID))
    .map((row) => String(row.props.accessibilityLabel));
/** A place, by its whole label: « Ménage, dans Maison ». */
export const place = (label: string) =>
  within(screen.getByTestId('category-card')).getByRole('button', { name: label });
export const chosen = () =>
  screen
    .getAllByTestId('card-place')
    .filter((row) => row.props.accessibilityState.selected)
    .map((row) => String(row.props.accessibilityLabel));
export const choose = (label: string) => press(place(label));
/** The row of the category itself. */
export const self = () => screen.getByTestId('card-self');

export async function openNew(): Promise<void> {
  await press(shelves().getByRole('button', { name: 'Nouvelle catégorie' }));
  await settle();
}
export async function cancel(): Promise<void> {
  await press(button('Annuler'));
  await settle();
}

/** What VoiceOver is told from now on. */
export function announcements(): () => string[] {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  return () => announce.mock.calls.map(([text]) => String(text));
}
