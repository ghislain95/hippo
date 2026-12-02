import { matchExpression, searchWords } from './searchQuery';

// The table of TestSearchWords (backend/internal/library/list_internal_test.go), as is.
describe('searchWords mirrors the server', () => {
  test.each<[string, string[]]>([
    ['kubernetes docker', ['kubernetes', 'docker']],
    ['  tarte\t tatin\n', ['tarte', 'tatin']],
    [' ', []],
    ['--', []],
    ['"*"', []],
    ['-- c++ "moderne (x)', ['c++', '"moderne', '(x)']],
    ['citron OR orange', ['citron', 'OR', 'orange']],
    ['title:citron 42 « » 2,5', ['title:citron', '42', '2,5']],
    ['spring-boot', ['spring-boot']],
    ['Détartrer', ['Détartrer']],
    // A letter for Go that unicode61 keeps nothing of: kept here, an empty phrase for FTS5.
    ['ᦰ citron', ['ᦰ', 'citron']],
  ])('searchWords(%j)', (q, want) => {
    expect(searchWords(q)).toEqual(want);
  });

  test("splits on Go's white space, not JavaScript's", () => {
    const [nel, nbsp, ideographic, bom] = [0x85, 0xa0, 0x3000, 0xfeff].map((code) =>
      String.fromCodePoint(code),
    );
    // U+0085 and U+00A0 split in Go; U+FEFF does not (the white space class of JavaScript would).
    expect(searchWords(`tarte${nel}tatin${nbsp}citron`)).toEqual(['tarte', 'tatin', 'citron']);
    expect(searchWords(`tarte${ideographic}tatin`)).toEqual(['tarte', 'tatin']);
    expect(searchWords(`tarte${bom}tatin`)).toEqual([`tarte${bom}tatin`]);
  });
});

describe('matchExpression mirrors the server', () => {
  test('each word is a quoted prefix, its quotes doubled', () => {
    expect(matchExpression(['c++', '"moderne', '(x)'])).toBe('"c++"* """moderne"* "(x)"*');
    expect(matchExpression(['title:citron'])).toBe('"title:citron"*');
    expect(matchExpression(['ᦰ', 'citron'])).toBe('"ᦰ"* "citron"*');
  });
});
