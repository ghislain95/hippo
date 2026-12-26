// Every text of « Ranger » (filing-sheet), and « Aussi dans » wherever an item is shown. Pure.
import { oneLine } from './names';
import type { AlertText } from './problems';

/** Before a colon, never on two lines. */
const NO_BREAK_SPACE = '\u00a0';

export const filingTexts = {
  title: 'Ranger',
  type: 'Type',
  cancel: 'Annuler',
  main: 'Principale',
  makeMain: 'En principale',
  /** The box of the main category, as VoiceOver reads it. */
  mainLabel: 'catégorie principale',
  unsorted: "Sans catégorie, l'élément est dans À trier.",
  noCategory: 'Aucune catégorie.',
  /** An item with a fiche given another type (RG-63). */
  keepsLayout: 'La fiche garde sa mise en forme.',
  /** Under the categories and the types (RG-61). */
  correctionKept: "Une correction n'est jamais défaite par une réanalyse.",
  proposedType: 'Proposé',
  /** « Annuler », once a category it would bring back is gone. */
  notUndone: "Une de ces catégories n'existe plus. L'élément reste où il est.",
  category: 'Catégorie',
  tags: 'Tags',
  /** A kind without any value. */
  none: 'Aucun',
  toSort: 'À trier',
  field: 'Chercher ou créer',
  /** What the two touches of a category do, above the tree. */
  touches: "Touche un nom pour y ranger l'élément, la case pour l'y mettre aussi.",
  add: 'Ajouter',
  takeOut: 'Retirer',
  unfold: 'Déplier',
  fold: 'Replier',
  tagsHelp: '5 tags au plus. Écrits en minuscules, avec des tirets.',
  existingTags: 'Tags existants',
  where: 'Où la mettre ?',
  firstLevel: 'Premier niveau',
  /** Every category, for one that is not offered. */
  elsewhere: 'Ailleurs…',
  placeTitle: 'Emplacement',
  /** The name goes to the AI, whatever is in it (RG-12, RG-52). */
  categoryRead: "L'IA lira ce nom pour ranger tes éléments.",
  typeRead: "Ses fiches seront génériques. L'IA lira ce nom pour le reconnaître.",
  offline: `Pas de réseau${NO_BREAK_SPACE}: tu peux ranger dans ce qui existe. Créer demande le serveur.`,
  /** A category created in the sheet, as VoiceOver reads it. */
  isNew: 'nouvelle',
} as const;

/** What the field says when nothing has what is typed. */
export const notFound = {
  category: 'Aucune catégorie de ce nom.',
  type: 'Aucun type de ce nom.',
  tags: 'Aucun tag de ce nom.',
} as const;

/** The button of the sheet: where the item goes, `main` being its name. */
export function saveLabel(main: string | null, wasToSort: boolean): string {
  if (main !== null) {
    return `Ranger dans ${main}`;
  }
  return wasToSort ? 'Garder dans À trier' : 'Mettre dans À trier';
}

/** « Créer « spring-boot » ». */
export function createLabel(name: string): string {
  return `Créer «${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}»`;
}

/** Where a new category goes: « Dans Tech › Dev », by the path of the one above it. */
export function placeText(path: string | null): string {
  return path === null ? filingTexts.firstLevel : `Dans ${path}`;
}

/** What was created and the item is not given. */
export function existsNow(name: string): string {
  return `«${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}» existe maintenant, sans élément.`;
}

/** A type just created and given, as VoiceOver is told. */
export function typeCreated(name: string): string {
  return `Type ${name} créé`;
}

/** The ✕ of a chosen tag, as VoiceOver reads it. */
export function takeOutLabel(name: string): string {
  return `Retirer ${name}`;
}

/** A tag of the draft added or taken out, as VoiceOver is told. */
export function tagAdded(name: string): string {
  return `${name} ajouté`;
}
export function tagTakenOut(name: string): string {
  return `${name} retiré`;
}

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

export const TAGS_CHANGED = 'Tags modifiés.';

/** After an « Annuler » that cannot take a first type back: the server clears none. */
export function typeStays(name: string): string {
  return `Le type reste${NO_BREAK_SPACE}: ${name}.`;
}
