// The TypeScript replicas of naming.Tag and naming.IsTag (backend/internal/naming/naming.go),
// checked by tagName.test.ts, which recopies TestTag and TestIsTag (naming_test.go) under the
// same names (item-fiche design D4). A change of one side changes the other. Go's and Hermes'
// Unicode tables may differ on rare letters: the server normalises again, its tag wins.

/** The length of a tag at most, in code points (RG-58). */
export const MAX_TAG_LENGTH = 40;

const TAG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COMBINING_MARK = /\p{Mn}/gu;
/**
 * Go's `unicode.IsSpace` (Latin-1: tab, line feed, vertical tab, form feed, carriage return,
 * space, U+0085, U+00A0; beyond: the White_Space property), then `_` and `-`. Not JavaScript's
 * `\s`, which lacks U+0085 and holds U+FEFF.
 */
const SEPARATOR = /^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000_-]$/u;

/**
 * The normalised form of a tag (RG-58): lower case, accents removed, each run of white space,
 * `_` and `-` replaced by one `-`, no `-` at either end, cut to 40 code points. Any other
 * character is kept, so that `isTag` refuses it. The result may be empty.
 */
export function normaliseTag(name: string): string {
  const unaccented = name.normalize('NFD').replace(COMBINING_MARK, '').toLowerCase();
  const runes: string[] = [];
  let dash = false;
  for (const rune of unaccented) {
    if (SEPARATOR.test(rune)) {
      dash = true;
      continue;
    }
    if (dash && runes.length > 0) {
      runes.push('-');
    }
    dash = false;
    runes.push(rune);
  }
  return runes.slice(0, MAX_TAG_LENGTH).join('').replace(/-+$/, '');
}

/** Whether `name`, already normalised, is a valid tag: lower-case letters and digits, in words joined by single dashes. */
export function isTag(name: string): boolean {
  return TAG_PATTERN.test(name);
}
