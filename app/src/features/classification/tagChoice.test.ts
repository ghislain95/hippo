import { sameTags, tagToAdd } from './tagChoice';

describe('tagToAdd, the tag a typed name adds (RG-58, RG-60)', () => {
  test.each<[string, string, string[], string | null]>([
    ['a name normalised', 'Spring Boot', ['java'], 'spring-boot'],
    ['accents removed', 'Été', [], 'ete'],
    ['blank', '  ', [], null],
    ['still not a tag', 'c++', [], null],
    ['already chosen', 'Java', ['java'], null],
    ['a sixth one', 'rust', ['a', 'b', 'c', 'd', 'e'], null],
  ])('%s', (_name, typed, chosen, expected) => {
    expect(tagToAdd(typed, chosen)).toBe(expected);
  });
});

describe('sameTags', () => {
  test('compares as sets', () => {
    expect(sameTags(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameTags(['a'], ['a', 'b'])).toBe(false);
    expect(sameTags([], [])).toBe(true);
  });
});
