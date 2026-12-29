// The title a user gives to an item, cleaned as the server cleans it (RG-163, item-title design D2):
// its code points, not those of JavaScript's `\s`, which lacks U+0085 and holds U+FEFF.

/** The length of a title at most once cleaned, in code points (`extraction.MaxTitleLength`). */
export const MAX_TITLE_LENGTH = 1_000;

const SPACE =
  '[\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]+';
const SPACES = new RegExp(SPACE, 'gu');
const EDGES = new RegExp(`^${SPACE}|${SPACE}$`, 'gu');

/** On one line: each run of white space is one space, and its edges have none. It may be empty. */
export function cleanTitle(text: string): string {
  return text.replace(SPACES, ' ').replace(/^ | $/g, '');
}

/** Without white space at its edges, its line breaks kept: a passage of a fiche (RG-164). */
export function trimSpaces(text: string): string {
  return text.replace(EDGES, '');
}

/** Whether a title may be kept: neither blank nor too long. */
export function isTitle(text: string): boolean {
  const title = cleanTitle(text);
  return title !== '' && [...title].length <= MAX_TITLE_LENGTH;
}
