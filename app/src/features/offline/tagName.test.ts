// Recopies every case of TestTag and TestIsTag (backend/internal/naming/naming_test.go) under the
// same names (item-fiche design D4): the code review checks that both tables match.
import { isTag, MAX_TAG_LENGTH, normaliseTag } from './tagName';

const long = 'abcdefghi-'.repeat(4) + 'jklmn'; // 45 runes

describe('TestTag', () => {
  test.each([
    ['spaces and capitals become a dash and lower case', 'Spring Boot', 'spring-boot'],
    ['a plain tag is kept', 'java', 'java'],
    ['accents are removed', 'Électronique', 'electronique'],
    ['underscores become dashes', 'machine_learning', 'machine-learning'],
    ['capital accented letters are folded', 'ÉCOLE', 'ecole'],
    ['a run of separators gives one dash and edges are trimmed', '--a__b  c--', 'a-b-c'],
    [
      'a tag is cut to 40 runes without a trailing dash',
      long,
      'abcdefghi-abcdefghi-abcdefghi-abcdefghi',
    ],
    ['a tag cut mid-word keeps 40 runes', 'a'.repeat(45), 'a'.repeat(40)],
    ['other characters are kept for the schema to refuse', 'c++', 'c++'],
    ['a ligature without decomposition is kept', 'œuvre', 'œuvre'],
    ['a digraph letter is lower-cased', 'Ǆ', 'ǆ'],
    ['tabs and newlines are separators', 'a\tb\nc', 'a-b-c'],
    ['a tag of separators only is empty', ' _- ', ''],
    ['an empty tag stays empty', '', ''],
    ['digits are kept', 'Go 1.22', 'go-1.22'],
    // App-only cases: Go's unicode.IsSpace, which JavaScript's \s is not.
    ['a next line is a separator', 'a\u0085b', 'a-b'],
    ['a zero width no-break space is kept', 'a\ufeffb', 'a\ufeffb'],
  ])('%s', (_name, input, want) => {
    const got = normaliseTag(input);
    expect(got).toBe(want);
    expect(Array.from(got).length).toBeLessThanOrEqual(MAX_TAG_LENGTH);
  });
});

describe('TestIsTag', () => {
  test.each([
    ['go', true],
    ['spring-boot', true],
    ['go-1-22', true],
    ['a'.repeat(40), true],
    ['', false],
    ['c++', false],
    ['cœur', false],
    ['go-', false],
    ['-go', false],
    ['a--b', false],
    ['Go', false],
    ['go 1', false],
    ['go_lang', false],
    ['go.1', false],
  ])('IsTag(%j) is %s', (input, want) => {
    expect(isTag(input)).toBe(want);
  });
});
