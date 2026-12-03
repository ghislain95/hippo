import { highlight } from './highlight';

type Segmenter = NonNullable<Parameters<typeof highlight>[2]>;

// Node has Intl.Segmenter, Hermes may not: both ways are tested (library design, Risks).
const intl: { Segmenter?: new (locale: string) => Segmenter } = Intl;
const segmenters: [string, Segmenter | null][] = [
  ['with Intl.Segmenter', intl.Segmenter === undefined ? null : new intl.Segmenter('fr')],
  ['without Intl.Segmenter', null],
];

const marked = (title: string, q: string, segmenter: Segmenter | null) =>
  highlight(title, q, segmenter)
    .filter((part) => part.marked)
    .map((part) => part.text);

const joined = (title: string, q: string, segmenter: Segmenter | null) =>
  highlight(title, q, segmenter)
    .map((part) => part.text)
    .join('');

test('Intl.Segmenter exists here', () => {
  expect(intl.Segmenter).toBeDefined();
});

describe('The search is local and follows the typing', () => {
  test('Found words are marked without changing the title', () => {
    const composed = 'Crème brûlée'.normalize('NFC');
    const decomposed = 'Crème brûlée'.normalize('NFD');
    const cases: [string, string, string[]][] = [
      [composed, 'creme', ['Crème'.normalize('NFC')]],
      [decomposed, 'creme', ['Crème'.normalize('NFD')]],
      ['Cœur de C++', 'c++', ['C', 'C']],
      ['Microservices', 'service', []],
      ['👩‍🍳 Cuisine', 'cui', ['Cui']],
    ];

    expect(composed).not.toBe(decomposed);
    for (const [, segmenter] of segmenters) {
      for (const [title, q, expected] of cases) {
        expect(marked(title, q, segmenter)).toEqual(expected);
        expect(joined(title, q, segmenter)).toBe(title);
      }
    }
  });
});

describe.each(segmenters)('The marked parts, %s', (_name, segmenter) => {
  test.each<[string, string, string[]]>([
    ['Kubernetes : régler les probes', 'kube probe', ['Kube', 'probe']],
    ['KUBERNETES', 'Kubé', ['KUBE']],
    ['Tarte tatin', '', []],
    ['Tarte tatin', '  ', []],
    ['Tarte tatin', '***', []],
    // The start of a decomposed accent takes its mark.
    ['Été'.normalize('NFD'), 'e', ['É'.normalize('NFD')]],
    // Phrases, as the index reads `"open-api"*`: whole words, then a start.
    ['Open API', 'open-ap', ['Open', 'AP']],
    ['Openness API', 'open-api', []],
    // A grapheme is never cut, even when its folded text is longer or shorter.
    ['İstanbul', 'is', ['İs']],
    ['Straße', 'stra', ['Stra']],
    ['naïveté', 'naive', ['naïve']],
    // No ligature is folded, as in the index.
    ['Cœur', 'coeur', []],
    // An emoji beside a word, its variation selector or its joiner, is never cut.
    ['☀️soleil', 'sol', ['sol']],
    ['👩‍🍳cuisine', 'cui', ['cui']],
    ['1️⃣ tarte', '1', ['1️⃣']],
    // A mark the index does not keep ends the word, as in the index.
    ['a\u0305b', 'b', ['b']],
    ['a\u0304b', 'b', []],
    // Two words on the same part.
    ['Kubernetes', 'kube kuber', ['Kuber']],
    ['日本語の本', '日本', ['日本']],
  ])('%s searched for %p', (title, q, expected) => {
    expect(marked(title, q, segmenter)).toEqual(expected);
    expect(joined(title, q, segmenter)).toBe(title);
  });
});
