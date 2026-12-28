// « Ranger » (filing-sheet) opened from the fiche of an item, on the app's real routes, and what a
// finger or VoiceOver finds in it. Imported by tests only.
import { fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { anAnalysedItem, openFiche, tipExample } from '@/features/fiche/__fixtures__/fiche';
import {
  aCategory,
  aContentType,
  type Category,
  type Item,
  type PageContent,
} from '@/features/offline/__fixtures__/builders';
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { press, screenText, settle, within, type App, type AppOptions } from '@/testing/renderApp';

import { following } from '../../__fixtures__/followedItem';

export const DEV = 1;
export const JAVA = 2;
export const CUISINE = 3;
export const MAISON = 5;
export const JARDIN = 6;
export const IA = 7;
export const INFRA = 8;
export const TECH = 9;

/** Roots, by name: Cuisine, Dev, IA, Infra, Maison. */
export const FLAT = [
  aCategory(IA, 'IA'),
  aCategory(INFRA, 'Infra'),
  aCategory(DEV, 'Dev'),
  aCategory(MAISON, 'Maison'),
  aCategory(CUISINE, 'Cuisine'),
];
/** Cuisine; Maison holding Jardin; Tech holding Dev, which holds Java & Spring. */
export const DEEP = [
  aCategory(TECH, 'Tech'),
  aCategory(DEV, 'Dev', { parent_id: TECH }),
  aCategory(JAVA, 'Java & Spring', { parent_id: DEV }),
  aCategory(MAISON, 'Maison'),
  aCategory(JARDIN, 'Jardin', { parent_id: MAISON }),
  aCategory(CUISINE, 'Cuisine'),
];
export const TYPES = [
  aContentType('tip', 'Astuce'),
  aContentType('tutorial', 'Tuto'),
  aContentType('note', 'Note'),
];

/** An item analysed and read, of type Astuce. */
export const anItemIn = (
  main: number | null,
  others: number[] = [],
  overrides: Partial<Item> = {},
): Item =>
  anAnalysedItem(tipExample(), {
    title: 'Virtual threads',
    category_id: main,
    secondary_category_ids: others,
    content_type: 'tip',
    read_status: 'read',
    read_progress: 1,
    read_at: '2026-11-25T08:00:00Z',
    ...overrides,
  });

/** What a `PATCH` of its categories holds. */
export const filed = (main: number | null, ...others: number[]) => ({
  category_id: main,
  secondary_category_ids: others,
});

export const fiche = () =>
  within(screen.getByTestId('fiche-scroll', { includeHiddenElements: true }));

type Options = Pick<AppOptions, 'server' | 'writes'>;
type Shown = { categories?: Category[] } & Pick<PageContent, 'contentTypes' | 'tags'> & Options;

/** The fiche of `item`, on a server that follows its writes. */
export function showFiche(
  item: Item,
  { categories = FLAT, contentTypes = TYPES, tags = [], ...options }: Shown = {},
): Promise<App> {
  return openFiche([item], {
    content: { categories, contentTypes, tags },
    ...following(item, tags),
    ...options,
  });
}

/** « Ranger », opened by the category of the fiche shown. */
export async function openSheet(): Promise<void> {
  await press(fiche().getByRole('button', { name: /^Ranger, / }));
  await settle();
}

export async function showSheet(...args: Parameters<typeof showFiche>): Promise<App> {
  const app = await showFiche(...args);
  await openSheet();
  return app;
}

/** What scrolls in the sheet: the choices, and all of it at the accessibility sizes. */
export const list = () => within(screen.getByTestId('filing-sheet'));

/** A category as VoiceOver finds it: one element. By its name, then its place when two have it. */
export const category = (name: string, place = '') =>
  list().getByRole('button', { name: new RegExp(`^${name}, ${place}`) });
export const isShown = (name: string) =>
  list().queryByRole('button', { name: new RegExp(`^${name}, `) }) !== null;
export const isChecked = (name: string) => category(name).props.accessibilityState.checked;

/** What a finger finds in a category. */
export const nameOf = (row: ReturnType<typeof category>) =>
  within(row).getByTestId('category-name');
/** The plus at its end, or its check; the main category has none. */
export const plusOf = (row: ReturnType<typeof category>) =>
  within(row).getByTestId('category-plus');
/** The symbols drawn in it, by their name for iOS. */
export const symbolsIn = (row: ReturnType<typeof category>): string[] =>
  row.queryAll((node) => /SymbolModule/.test(node.type)).map(({ props }) => String(props.name));
export const arrowOf = (row: ReturnType<typeof category>) =>
  within(row).getByTestId('category-arrow');

export const move = (name: string) => press(nameOf(category(name)));
/** Touches the plus of each, or its check. */
export const check = async (...names: string[]) => {
  for (const name of names) {
    await press(plusOf(category(name)));
  }
};

/** The categories of the draft over the field, as they are written; empty without any. */
export const chips = (): string[] =>
  screen.queryAllByTestId('filing-chip').map((chip) => screenText(chip).replaceAll('\n', ' '));
/** Touches the cross of a chip. */
export const takeOut = (name: string) => press(button(`Retirer ${name}`));
export const unfold = (name: string) => press(arrowOf(category(name)));

/** What VoiceOver reads of every category shown, in order. */
export const labels = () =>
  list()
    .getAllByTestId('category')
    .map((row) => String(row.props.accessibilityLabel));

/** What VoiceOver reads of those the item is in. */
export const checkedLabels = () =>
  list()
    .getAllByTestId('category')
    .filter((row) => row.props.accessibilityState.checked)
    .map((row) => String(row.props.accessibilityLabel));

/** The main category shown, then the others, in the order of the tree. */
export const shownFiling = () => {
  const checked = checkedLabels();
  const first = (label: string) => label.split(', ')[0];
  const isMain = (label: string) => label.includes('catégorie principale');
  return [checked.filter(isMain).map(first), checked.filter((label) => !isMain(label)).map(first)];
};

/** « Catégorie », « Type » or « Tags », with its value; « Catégories » once there are two. */
export const kind = (label: string) =>
  screen.getByRole('button', { name: new RegExp(`^${label.replace(/s$/, '')}s?, `) });
export const kindValues = () =>
  ['Catégorie', 'Type', 'Tags'].map((label) => String(kind(label).props.accessibilityLabel));
export const openKind = (label: string) => press(kind(label));

export const type = (name: string) =>
  within(screen.getByTestId('type-choices')).getByRole('button', {
    name: new RegExp(`^${name}, `),
  });
export async function giveType(name: string): Promise<void> {
  await openKind('Type');
  await press(type(name));
}

export const field = () => screen.getByLabelText('Chercher ou créer');
export async function typeText(text: string): Promise<void> {
  // Never typed in without it: what comes before is what iOS gives back (`useSettledField`).
  await fireEvent(field(), 'focus');
  await fireEvent.changeText(field(), text);
  await settle(50);
}
export async function pressReturn(): Promise<void> {
  await fireEvent(field(), 'submitEditing');
  await settle(50);
}

/** « Créer « Électricité » »: the row that opens the card of a category, or creates the type. */
export const createLabel = (name: string) => `Créer «${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}»`;
export const creates = (name: string) => screen.queryByRole('button', { name: createLabel(name) });
export const create = async (name: string): Promise<void> => {
  await press(button(createLabel(name)));
  await settle();
};
/** « Nouvelle », beside the field. */
export async function newCategory(): Promise<void> {
  await press(button('Nouvelle catégorie'));
  await settle();
}

/** The button at the bottom, by what it says. */
export const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** By default, whatever it says: at the accessibility sizes, « Ranger » in the bar. */
export async function save(
  name: string | RegExp = /^(Ranger|Mettre|Garder)( dans .+)?$/,
): Promise<void> {
  await press(button(name));
  await settle();
}
export async function cancel(): Promise<void> {
  await press(button('Annuler'));
  await settle();
}

/** What VoiceOver is told from now on. */
export const announcements = () =>
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
