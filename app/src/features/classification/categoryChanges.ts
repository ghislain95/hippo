// What the card of a category sends (explore design D10, category-card design D2). Pure.
import type { components } from '@/api/schema.gen';
import {
  flattenTree,
  type CategoryNode,
  type CategoryRowOfTree,
} from '@/features/offline/categoryTree';
import type { CategoryIconKey } from '@/ui/categoryIcons';

import { ANSWERED, changedIn } from './changedIn';
import { lengthOf, oneLine } from './names';

type Category = components['schemas']['Category'];

export const NAME_MAX = 50;
export const DESCRIPTION_MAX = 200;

/** What the sheet shows and edits. */
export type CategoryFields = {
  name: string;
  /** Blank for none. */
  description: string;
  /** Null for a root. */
  parentId: number | null;
  /** A swatch; null for the colour of those above (a subcategory) or no choice (a new root). */
  color: string | null;
  /**
   * Its own icon, one a newer server added included; null for the icon of those above (a
   * subcategory) or none.
   */
  icon: CategoryIconKey | null;
};

/** The fields of a stored category, as the sheet shows them when it opens. */
export function fieldsOf(category: Category): CategoryFields {
  return {
    name: oneLine(category.name),
    description: category.description ?? '',
    parentId: category.parent_id,
    // In upper case, as the swatches send it: touching the selected swatch changes nothing.
    color: category.color?.toUpperCase() ?? null,
    icon: category.icon,
  };
}

/** The fields of a new category, a root or under `parentId`, without a colour nor an icon of its own. */
export function newFields(parentId: number | null): CategoryFields {
  return { name: '', description: '', parentId, color: null, icon: null };
}

/** A description as it is sent, of a category or a type: trimmed, null for a blank one. */
export function descriptionOf(description: string): string | null {
  const trimmed = description.trim();
  return trimmed === '' ? null : trimmed;
}

/** The members of a category the sheet writes. */
function membersOf({ name, description, parentId, color, icon }: CategoryFields) {
  return {
    name: name.trim(),
    description: descriptionOf(description),
    parent_id: parentId,
    color,
    icon,
  };
}

/**
 * The members that changed from the fields shown when the sheet opened, and those sent without an
 * answer, only: a name or a description the AI wrote and the user did not touch is never sent back
 * (RG-52, RG-74).
 */
export function changedMembers(
  initial: CategoryFields,
  fields: CategoryFields,
  unanswered: ReadonlySet<string> = ANSWERED,
): components['schemas']['CategoryPatch'] {
  return changedIn(membersOf(initial), membersOf(fields), unanswered);
}

/** The body of a creation: the name, then only the members set. */
export function creationBody(fields: CategoryFields): components['schemas']['CategoryCreate'] {
  const description = descriptionOf(fields.description);
  return {
    name: fields.name.trim(),
    ...(fields.parentId === null ? {} : { parent_id: fields.parentId }),
    ...(description === null ? {} : { description }),
    ...(fields.color === null ? {} : { color: fields.color }),
    ...(fields.icon === null ? {} : { icon: fields.icon }),
  };
}

/** Why a name cannot be sent, said under it; null when it can, or when it is blank. */
export function nameError(name: string): string | null {
  return lengthOf(name.trim()) > NAME_MAX ? '50 caractères au plus.' : null;
}

/** Whether a name can be sent: 1 to 50 characters once trimmed. */
export function isNameValid(name: string): boolean {
  return name.trim() !== '' && nameError(name) === null;
}

/** Why a description cannot be sent, said under it; null when it can. */
export function descriptionError(description: string): string | null {
  return lengthOf(description.trim()) > DESCRIPTION_MAX ? '200 caractères au plus.' : null;
}

/**
 * Where a category can be placed (RG-51): every category of the copy at any level, proposals
 * included, without itself nor those below it; every one for a new category (a null id).
 */
export function placeChoices(selfId: number | null, tree: CategoryNode[]): CategoryRowOfTree[] {
  return flattenTree(tree).filter(
    ({ category, parents }) =>
      category.id !== selfId && !parents.some((parent) => parent.id === selfId),
  );
}

/** Whether a category has another place to go than its own: a lone root has none. */
export function canMove(category: Category, tree: CategoryNode[]): boolean {
  return category.parent_id !== null || placeChoices(category.id, tree).length > 0;
}

/** A category of the tree by its id, with those above it. */
export function findInTree(tree: CategoryNode[], id: number): CategoryRowOfTree | null {
  return flattenTree(tree).find(({ category }) => category.id === id) ?? null;
}

/** Said by VoiceOver once a category has another parent; a null one for the root. */
export function movedAnnouncement(name: string, parentName: string | null): string {
  return parentName === null ? `${name} est tout en haut` : `${name} est dans ${parentName}`;
}

/** Said when the name of a category is taken where it goes (RG-54). */
export function takenName(name: string, parentName: string | null): string {
  const where = parentName === null ? 'à la racine' : `sous ${parentName}`;
  return `« ${name} » existe déjà ${where}.`;
}

/** The same with the way to have one of the two (RG-74), where categories are managed. */
export function takenNameMessage(name: string, parentName: string | null): string {
  return `${takenName(name, parentName)} Pour réunir les deux, fusionne-les.`;
}
