// What the sheet of a content type sends (content-type-create design D7). Pure.
import type { components } from '@/api/schema.gen';

import { descriptionOf } from './categoryChanges';
import { ANSWERED, changedIn } from './changedIn';
import { lengthOf, oneLine } from './names';

type ContentType = components['schemas']['ContentType'];

/** The most characters of a type's name (contract, RG-09). */
export const TYPE_NAME_MAX = 40;

/** What the sheet shows and edits. */
export type TypeFields = {
  name: string;
  /** « Quand l'utiliser »; blank for none. */
  description: string;
};

/** The fields of a new type. */
export const NEW_TYPE: TypeFields = { name: '', description: '' };

/** The fields of a stored type, as the sheet shows them when it opens. */
export function fieldsOf(type: ContentType): TypeFields {
  // Absent, not null, in a row an older server answered.
  return { name: oneLine(type.name), description: type.description ?? '' };
}

/** The members of a type the sheet writes. */
function membersOf({ name, description }: TypeFields) {
  return { name: name.trim(), description: descriptionOf(description) };
}

/**
 * The members that changed from the fields shown when the sheet opened, and those sent without an
 * answer, only: a name the AI wrote and the user did not touch is never sent back, which would accept
 * a proposal (RG-72).
 */
export function changedMembers(
  initial: TypeFields,
  fields: TypeFields,
  unanswered: ReadonlySet<string> = ANSWERED,
): components['schemas']['ContentTypePatch'] {
  return changedIn(membersOf(initial), membersOf(fields), unanswered);
}

/** The body of a creation: the name, then the description when there is one. */
export function creationBody(fields: TypeFields): components['schemas']['ContentTypeCreate'] {
  const description = descriptionOf(fields.description);
  return { name: fields.name.trim(), ...(description === null ? {} : { description }) };
}

/** Why a name cannot be sent, said under it; null when it can, or when it is blank. */
export function nameError(name: string): string | null {
  return lengthOf(name.trim()) > TYPE_NAME_MAX ? `${TYPE_NAME_MAX} caractères au plus.` : null;
}

/** Whether a name can be sent: 1 to 40 characters once trimmed. */
export function isNameValid(name: string): boolean {
  return name.trim() !== '' && nameError(name) === null;
}
