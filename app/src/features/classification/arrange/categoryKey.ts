// The TypeScript twin of naming.CategoryKey (backend/internal/naming/naming.go): both suites read the
// same cases, backend/internal/naming/testdata/category_keys.json (filing-sheet design D4). A change
// of one side changes the other.

/** One letter at a time, as Go does: on a whole word, JavaScript ends « ΟΔΟΣ » with another sigma. */
const lowerCase = (text: string) => Array.from(text, (letter) => letter.toLowerCase()).join('');

const COMBINING_MARK = /\p{Mn}/gu;
/** Go's `unicode.IsSpace`, not JavaScript's `\s`, which lacks U+0085 and holds U+FEFF. */
const SPACES = /[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/gu;

/**
 * The normalised name of a category or of a type (RG-54): lower case, accents removed, each run of
 * white space collapsed into one space, edges trimmed. Two siblings never have the same, nor do two
 * types. It orders and offers: the server alone refuses a name.
 */
export function categoryNameKey(name: string): string {
  return lowerCase(name.normalize('NFD').replace(COMBINING_MARK, ''))
    .replace(SPACES, ' ')
    .replace(/^ | $/g, '');
}
