// Recopies every case of TestCategoryKey (backend/internal/naming/naming_test.go) under the same
// names (category-order design D8): the code review checks that both tables match.
import { categoryKey } from './categoryKey';

describe('TestCategoryKey', () => {
  test.each([
    ['edges are trimmed and accents removed', '  ménage ', 'menage'],
    ['capital accents are folded', 'Ménage', 'menage'],
    ['inner spaces are collapsed', 'Java  &  Spring', 'java & spring'],
    ['different words stay different', 'Java et Spring', 'java et spring'],
    ['capitals are lower-cased', 'KUBERNETES', 'kubernetes'],
    ['tabs and newlines collapse into one space', 'Infra\t&\n DevOps', 'infra & devops'],
    ['punctuation is kept', 'CI/CD', 'ci/cd'],
    ['underscores and dashes are kept', 'Auto-hébergement_x', 'auto-hebergement_x'],
    ['a ligature without decomposition is kept', 'Œuvre', 'œuvre'],
    ['a name of spaces only is empty', '   ', ''],
    // App-only cases: Go's unicode.IsSpace, which JavaScript's \s is not.
    ['a next line is a space', 'a\u0085b', 'a b'],
    ['a zero width no-break space is kept', 'a\ufeffb', 'a\ufeffb'],
  ])('%s', (_name, input, want) => {
    expect(categoryKey(input)).toBe(want);
  });
});
