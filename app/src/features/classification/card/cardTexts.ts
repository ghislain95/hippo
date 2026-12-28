// Every text of the card of a category (category-card). Pure.
import { filingTexts } from '../filingTexts';
import { rowLabel } from '../tree/labels';

/** Inside the quotes, never on two lines. */
const NO_BREAK_SPACE = '\u00a0';

const quoted = (name: string) => `«${NO_BREAK_SPACE}${name}${NO_BREAK_SPACE}»`;

export const cardTexts = {
  newTitle: 'Nouvelle catégorie',
  editTitle: 'Modifier',
  cancel: 'Annuler',
  name: 'Nom',
  namePlaceholder: 'Son nom',
  description: 'Description (facultative)',
  descriptionPlaceholder: "Ce qui va dedans, pour aider l'IA (facultatif)",
  /** In sight until the category is sent (RG-52). */
  aiReads: "L'IA lit le nom et la description pour ranger.",
  icon: "Changer la couleur et l'icône",
  tabs: 'Ce que tu règles',
  placeTab: 'Où la mettre',
  lookTab: 'Couleur et icône',
  search: 'Chercher dans tes catégories',
  firstLevel: filingTexts.firstLevel,
  yourCategory: 'Ta catégorie',
  isNew: 'Nouvelle',
  isHere: 'Ici',
  subcategoriesFollow: 'Ses sous-catégories la suivent.',
  colour: 'Couleur',
  iconTitle: 'Icône',
  offline: 'Pas de réseau. Créer et modifier demandent le serveur.',
  proposal:
    "Proposée par l'IA. Renommer l'accepte ; changer la description, l'emplacement, la couleur ou l'icône, non.",
  askName: 'Donne-lui un nom',
  askPlace: 'Choisis où la mettre',
  save: 'Enregistrer',
  /** In the bar, where the name has no room. */
  create: 'Créer',
  saved: 'Enregistré.',
} as const;

/** « « Outils » existe déjà ici »: a sister has the name where the category goes. */
export function takenHere(name: string): string {
  return `${quoted(name)} existe déjà ici`;
}

/** « Comme Voyages »: the colour or the icon of the one directly above. */
export function likeParent(name: string): string {
  return `Comme ${name}`;
}

/** « dans Maison › Ménage » as VoiceOver reads where the category goes, « au premier niveau ». */
const placeSaid = (path: string | null): string =>
  path === null ? 'au premier niveau' : `dans ${path}`;

/** What VoiceOver reads of the row of the category: « Tests, nouvelle, au premier niveau ». */
export function selfLabel(name: string, isNew: boolean, path: string | null, follows: boolean) {
  return rowLabel([
    name,
    (isNew ? cardTexts.isNew : cardTexts.isHere).toLowerCase(),
    placeSaid(path),
    follows ? cardTexts.subcategoriesFollow : null,
  ]);
}

/** Said by VoiceOver once another place is touched: « Tests, dans Maison › Ménage ». */
export function placedAnnouncement(name: string, path: string | null): string {
  return `${name}, ${placeSaid(path)}`;
}

/** Said once a category is created: « « Lille » est dans Voyages. », « « Jardin » est créée. ». */
export function createdText(name: string, path: string | null): string {
  return path === null ? `${quoted(name)} est créée.` : `${quoted(name)} est dans ${path}.`;
}

/** Said once a category has another place. */
export function movedText(name: string, path: string | null): string {
  return `${quoted(name)} est ${placeSaid(path)}.`;
}
