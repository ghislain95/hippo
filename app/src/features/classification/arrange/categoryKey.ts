// The TypeScript replica of naming.CategoryKey (backend/internal/naming/naming.go), checked by
// categoryKey.test.ts, which recopies TestCategoryKey (naming_test.go) under the same names
// (category-order design D8). A change of one side changes the other. Go's and Hermes' Unicode
// tables may differ on rare letters: the server decides.

const COMBINING_MARK = /\p{Mn}/gu;
/** Go's `unicode.IsSpace`, not JavaScript's `\s`, which lacks U+0085 and holds U+FEFF. */
const SPACES = /[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/gu;

/**
 * The normalised name of a category (RG-54): lower case, accents removed, each run of white space
 * collapsed into one space, edges trimmed. Two siblings never have the same.
 */
export function categoryKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(COMBINING_MARK, '')
    .toLowerCase()
    .replace(SPACES, ' ')
    .replace(/^ | $/g, '');
}
