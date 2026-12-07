// What the category sheet sends (explore design D10). Pure.
import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/queries';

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
  /** A swatch; null for the root's colour (a subcategory) or no choice (a new root). */
  color: string | null;
};

/** The fields of a stored category, as the sheet shows them when it opens. */
export function fieldsOf(category: Category): CategoryFields {
  return {
    name: oneLine(category.name),
    description: category.description ?? '',
    parentId: category.parent_id,
    // In upper case, as the swatches send it: touching the selected swatch changes nothing.
    color: category.color?.toUpperCase() ?? null,
  };
}

/** The fields of a new category, a root or under `parentId`, with its root's colour. */
export function newFields(parentId: number | null): CategoryFields {
  return { name: '', description: '', parentId, color: null };
}

function descriptionOf(description: string): string | null {
  const trimmed = description.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * The members that changed from the fields shown when the sheet opened, and only those: a name or
 * a description the AI wrote and the user did not touch is never sent back (RG-52, RG-74).
 */
export function changedMembers(
  initial: CategoryFields,
  fields: CategoryFields,
): components['schemas']['CategoryPatch'] {
  const patch: components['schemas']['CategoryPatch'] = {};
  if (fields.name.trim() !== initial.name.trim()) {
    patch.name = fields.name.trim();
  }
  if (descriptionOf(fields.description) !== descriptionOf(initial.description)) {
    patch.description = descriptionOf(fields.description);
  }
  if (fields.parentId !== initial.parentId) {
    patch.parent_id = fields.parentId;
  }
  if (fields.color !== initial.color) {
    patch.color = fields.color;
  }
  return patch;
}

/** The body of a creation: the name, then only the members set. */
export function creationBody(fields: CategoryFields): components['schemas']['CategoryCreate'] {
  const description = descriptionOf(fields.description);
  return {
    name: fields.name.trim(),
    ...(fields.parentId === null ? {} : { parent_id: fields.parentId }),
    ...(description === null ? {} : { description }),
    ...(fields.color === null ? {} : { color: fields.color }),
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
 * Where a category can be placed (RG-51): the roots of the copy, proposals included, without the
 * category itself, and without a subcategory listed among the roots because its root is absent.
 */
export function placeChoices(selfId: number | null, tree: CategoryNode[]): Category[] {
  return tree.filter((root) => root.parent_id === null && root.id !== selfId);
}

/** A category of the tree by its id, with its root when it is listed under one. */
export function findInTree(
  tree: CategoryNode[],
  id: number,
): { category: Category; root: Category | null } | null {
  for (const root of tree) {
    if (root.id === id) {
      return { category: root, root: null };
    }
    const sub = root.subcategories.find((category) => category.id === id);
    if (sub !== undefined) {
      return { category: sub, root };
    }
  }
  return null;
}

/** Said under the name when the server finds it taken where the category goes (RG-54, RG-74). */
export function takenNameMessage(name: string, parentName: string | null): string {
  const where = parentName === null ? 'à la racine' : `sous ${parentName}`;
  return `« ${name} » existe déjà ${where}. Pour réunir les deux, fusionne-les.`;
}
