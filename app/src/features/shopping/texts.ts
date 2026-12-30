// Every text of the shopping list and its accessibility labels, as the mockups of `shopping-list`
// give them. Pure: no React.
import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { servingsText, type Servings } from '@/features/recipe/servings';

import type { Aisle } from './aisles';
import type { ListedRecipe } from './recipe';

export const aisleTitles: Record<Aisle, string> = {
  produce: 'Fruits et légumes',
  bakery: 'Pain et pâtisserie',
  dairy: 'Crèmerie et œufs',
  meat: 'Viandes et poissons',
  grocery: 'Épicerie',
  frozen: 'Surgelés',
  drinks: 'Boissons',
  household: 'Maison',
  other: 'Autres',
};

export const listTexts = {
  title: 'Courses',
  /** Its row in the library. */
  row: 'Liste de courses',
  add: 'Ajouter (café, éponges…)',
  addLabel: 'Ajouter à la liste de courses',
  byHand: 'Ajouté à la main',
  /** After a recipe: its part is multiplied, but its text could not be. */
  kept: "quantité d'origine",
  removeTicked: 'Retirer les cochés',
  tickedRemoved: 'Cochés retirés',
  remove: 'Retirer',
  seeRecipe: 'Voir la recette',
  more: "Plus d'actions",
  empty: 'Vider la liste',
  /** On the sea, after the number of rows left. */
  toTake: 'à prendre',
  allTaken: 'Tout est pris',
  nothing: 'Rien à acheter',
  nothingHint: 'Ouvre une recette, choisis les portions, puis « Ajouter à la liste de courses ».',
  seeRecipes: 'Voir les recettes',
  notReceived: 'Liste pas encore reçue',
  notReceivedHint:
    'Elle arrive avec la prochaine synchronisation. Vérifie que Tailscale est actif, puis réessaie.',
  retry: 'Réessayer',
  notKept: "La liste n'a pas pu être modifiée",
  notKeptMessage: "Rien n'a changé. Réessaie.",
} as const;

export const emptyConfirmation = {
  title: 'Vider la liste ?',
  message: "Tout ce qu'elle montre est retiré, coché ou non.",
  verb: 'Vider',
} as const;

/** The longest title the detail of a row draws whole. */
const SHORT_TITLE = 24;

/** « Curry de pois chiches… », cut after a word, so that two recipes hold on a line or two. */
export function shortTitle(title: string): string {
  if (Array.from(title).length <= SHORT_TITLE) {
    return title;
  }
  const end = title.lastIndexOf(' ', SHORT_TITLE);
  // By characters: an emoji is never cut in two.
  const start = /\p{L}/u.test(title.slice(0, Math.max(end, 0)))
    ? title.slice(0, end)
    : Array.from(title).slice(0, SHORT_TITLE).join('');
  return `${start.replace(/[\s.,;:–-]+$/, '')}…`;
}

/** « 2 changements à envoyer », beside the sync line. */
export function waitingText(count: number): string {
  return `${count}${NO_BREAK_SPACE}${count < 2 ? 'changement' : 'changements'} à envoyer`;
}

/** « pour 2 recettes », under what is left to take. */
export function forRecipesText(count: number): string {
  return `pour ${count}${NO_BREAK_SPACE}${count < 2 ? 'recette' : 'recettes'}`;
}

export function basketTitle(count: number): string {
  return `Dans le panier · ${count}`;
}

/** Said by VoiceOver when a row changes place under the finger. */
export function movedText(name: string, ticked: boolean): string {
  return `${name}, ${ticked ? 'dans le panier' : 'à acheter'}`;
}

export function addedText(name: string): string {
  return `Ajouté à la liste${NO_BREAK_SPACE}: ${name}`;
}

/** One entry for each recipe of a row: named once they are several. */
export function seeRecipeText(title: string, several: boolean): string {
  return several ? `${listTexts.seeRecipe}${NO_BREAK_SPACE}: ${title}` : listTexts.seeRecipe;
}

/** What VoiceOver reads of the number of the library's row. */
export function leftToBuy(count: number): string {
  return `${count} à acheter`;
}

export const sheetTexts = {
  title: 'Ajouter aux courses',
  cancel: 'Annuler',
  all: 'Tous',
  none: 'Aucun',
  left: 'Plus dans la recette',
  remove: 'Retirer cette recette de la liste',
} as const;

/** « Ajouter 9 ingrédients », or « Mettre à jour, 9 ingrédients » for a recipe of the list. */
export function saveText(count: number, listed: boolean): string {
  const ingredients = `${count}${NO_BREAK_SPACE}${count < 2 ? 'ingrédient' : 'ingrédients'}`;
  return listed ? `Mettre à jour, ${ingredients}` : `Ajouter ${ingredients}`;
}

export const ficheTexts = {
  add: 'Ajouter à la liste de courses',
  seeList: 'Voir la liste',
} as const;

/** « , pour 6 », or « , × 2 » without a number of portions; nothing at the quantities as written. */
function portionsPart(servings: Servings | null, chosen: number): string {
  if (servings !== null) {
    return `, pour${NO_BREAK_SPACE}${chosen}`;
  }
  return `, ×${NO_BREAK_SPACE}${chosen === 0.5 ? '½' : chosen}`;
}

/** The button of a recipe in the list at the portions shown. */
export function inListText(servings: Servings | null, chosen: number): string {
  return `Dans la liste${servings === null && chosen === 1 ? '' : portionsPart(servings, chosen)}`;
}

/** The button of a recipe in the list at other portions. */
export function updateText(servings: Servings | null, chosen: number): string {
  return `Mettre la liste à jour${portionsPart(servings, chosen)}`;
}

/** « Dans la liste pour 6 personnes. », under the button that brings it to others. */
export function listedText(
  servings: Servings | null,
  { portions, factor }: Pick<ListedRecipe, 'portions' | 'factor'>,
): string {
  if (portions === null) {
    return `${inListText(null, factor)}.`;
  }
  const what = servings === null ? String(portions) : servingsText(servings, portions);
  return `Dans la liste pour ${what.endsWith('.') ? what : `${what}.`}`;
}
