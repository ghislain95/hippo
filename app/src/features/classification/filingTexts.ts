// Every text of « Ranger » and of the choice of the type (item-fiche, secondary-categories design
// D8). Pure.
import { oneLine } from './names';
import type { AlertText } from './problems';

/** Before a colon, never on two lines. */
const NO_BREAK_SPACE = '\u00a0';

export const filingTexts = {
  title: 'Ranger',
  type: 'Type',
  close: 'OK',
  cancel: 'Annuler',
  main: 'Principale',
  makeMain: 'En principale',
  /** The box of the main category, as VoiceOver reads it. */
  mainLabel: 'catégorie principale',
  unsorted: "Sans catégorie, l'élément est dans À trier.",
  noCategory: 'Aucune catégorie.',
  /** An item with a fiche given another type (RG-63). */
  keepsLayout: 'La fiche garde sa mise en forme.',
  newType: 'Nouveau type',
  proposedType: 'Proposé',
  /** « Annuler », once a category it would bring back is gone. */
  notUndone: "Une de ces catégories n'existe plus. L'élément reste où il est.",
} as const;

/** One category more than the server takes. */
export const TOO_MANY: AlertText = {
  title: '51 catégories au plus',
  message: 'Retires-en une pour en ajouter une autre.',
};

/** The queue could not be written: nothing was done, and the gesture says so. */
export const NOT_KEPT: AlertText = {
  title: 'Enregistrement impossible',
  message: "Le geste n'a pas pu être gardé sur l'iPhone. Réessaie.",
};

/** « Aussi dans Infra, Dev »; null without any other category. */
export function alsoIn(others: readonly { name: string }[]): string | null {
  return others.length === 0
    ? null
    : `Aussi dans ${others.map(({ name }) => oneLine(name)).join(', ')}`;
}

/** The same within what VoiceOver reads of an item: « aussi dans Infra, Dev ». */
export function alsoInLabel(others: readonly { name: string }[]): string | null {
  return alsoIn(others)?.replace('Aussi', 'aussi') ?? null;
}

/** « Rangé dans Cuisine. », « Dans À trier. », without a main category. */
export function filedText(main: string | null): string {
  return main === null ? 'Dans À trier.' : `Rangé dans ${main}.`;
}

/** « Type : Tuto. ». */
export function typeText(name: string): string {
  return `Type${NO_BREAK_SPACE}: ${name}.`;
}

/** After an « Annuler » that cannot take a first type back: the server clears none. */
export function typeStays(name: string): string {
  return `Le type reste${NO_BREAK_SPACE}: ${name}.`;
}
