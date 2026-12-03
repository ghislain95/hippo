// The words and FTS5 expression of a search (design D12). Mirrors `searchWords`
// (backend/internal/library/list.go) and `matchExpression` (backend/internal/store/reading.go):
// a change there must be made here too.

/**
 * The code points of Go's `unicode.IsSpace`, which `strings.Fields` splits on: JavaScript's `\s`
 * differs (it matches U+FEFF and not U+0085).
 */
const GO_SPACES = new Set([
  0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x20, 0x85, 0xa0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004,
  0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000,
]);

const LETTER_OR_NUMBER = /[\p{L}\p{N}]/u;

/** The searchable words of a query: those holding a letter or a number. Never an empty word. */
export function searchWords(q: string): string[] {
  const fields: string[] = [];
  let field = '';
  for (const char of q) {
    if (GO_SPACES.has(char.codePointAt(0) ?? 0)) {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields.filter((word) => LETTER_OR_NUMBER.test(word));
}

/** Whether a query is made of white space only: no search at all (library design D3). */
export function isBlank(q: string): boolean {
  return [...q].every((char) => GO_SPACES.has(char.codePointAt(0) ?? 0));
}

/**
 * The FTS5 expression of the words: each one a string, its quotes doubled, followed by `*` (a
 * prefix query), joined by FTS5's implicit AND. Operators, column filters and punctuation are
 * plain characters inside a string. Always bound as a parameter, never written into the SQL.
 */
export function matchExpression(words: string[]): string {
  return words.map((word) => `"${word.replaceAll('"', '""')}"*`).join(' ');
}
