// What the field of « Ranger » finds (filing-sheet design D4). Pure.
import { categoryNameKey } from './arrange/categoryKey';
import { lengthOf } from './names';

/** The shortest name looked for in the text: « thé » would come under « théâtre ». */
const MIN_HELD_NAME = 4;

/**
 * What two names are compared by here: the normalised name, whatever its apostrophe and its joined
 * letters. The keyboard of the iPhone types « ’ » where most names hold « ' », and « œufs » is often
 * typed « oeufs »: the server tells them apart, a search must not.
 */
const searchKey = (name: string) =>
  categoryNameKey(name).replaceAll('’', "'").replaceAll('œ', 'oe').replaceAll('æ', 'ae');

/** Whether a name found is the very one typed, for the return key: `found` gives it first. */
export const isSameName = (query: string, name: string): boolean =>
  searchKey(query) === searchKey(name);

/** The groups of what is found, in the order shown. */
const GROUPS = ['same', 'starts', 'near'] as const;

function groupOf(name: string, text: string): (typeof GROUPS)[number] | null {
  if (name === text) {
    return 'same';
  }
  if (name.startsWith(text)) {
    return 'starts';
  }
  // « Recettes » finds Recette too: what is near is shown before a creation.
  const isNear = name.includes(text) || (lengthOf(name) >= MIN_HELD_NAME && text.includes(name));
  return isNear ? 'near' : null;
}

/**
 * The choices whose name holds the text typed, or is held in it: the same name first, then those
 * that start with the text, then the others, each group in the order given. For tags, the caller gives
 * what `normaliseTag` makes of the text: « Spring Boot » alone does not find `spring-boot`. A blank
 * text leaves them all.
 */
export function found<T>(query: string, choices: readonly T[], nameOf: (choice: T) => string): T[] {
  const text = searchKey(query);
  const grouped = choices.map((choice) => ({
    choice,
    group: groupOf(searchKey(nameOf(choice)), text),
  }));
  return GROUPS.flatMap((group) =>
    grouped.filter((each) => each.group === group).map(({ choice }) => choice),
  );
}
