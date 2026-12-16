import generic from '../../../../docs/prompt/schemas/examples/generic.json';
import note from '../../../../docs/prompt/schemas/examples/note.json';
import place from '../../../../docs/prompt/schemas/examples/place.json';
import recipe from '../../../../docs/prompt/schemas/examples/recipe.json';
import resource from '../../../../docs/prompt/schemas/examples/resource.json';
import techArticle from '../../../../docs/prompt/schemas/examples/tech_article.json';
import tip from '../../../../docs/prompt/schemas/examples/tip.json';
import tutorial from '../../../../docs/prompt/schemas/examples/tutorial.json';

import { searchText } from './searchText';

// The cases of backend/internal/analysis/searchtext_test.go (TestSearchText), as is.
describe('searchText mirrors the server', () => {
  test.each([
    [
      "emits every string in document order, without the template nor a code block's language",
      '{"template":"generic","summary":"Résumé A","sections":[{"heading":"Titre B","body":"Corps C",' +
        '"code":[{"language":"bash","code":"ls -la","caption":null}]}],"key_points":["Point D"]}',
      'Résumé A\nTitre B\nCorps C\nls -la\nPoint D',
    ],
    [
      'keeps a root member named language, numbers and booleans are left out',
      '{"template":"resource","language":"fr","count":3,"free":true,"links":[{"label":"template","url":"https://example.com"}]}',
      'fr\ntemplate\nhttps://example.com',
    ],
    [
      'keeps a nested template member and empty objects and arrays',
      '{"template":"note","a":{},"b":[],"c":{"template":"x","d":[["deep"]]}}',
      'x\ndeep',
    ],
    ['an empty fiche has no text', '{}', ''],
  ])('%s', (_name, fiche, want) => {
    expect(searchText(JSON.parse(fiche))).toBe(want);
  });

  test("a free section gives its heading, its text and its code, not the code's language", () => {
    const fiche = {
      template: 'tip',
      tip: 'Astuce A',
      steps: [],
      extra_sections: [
        {
          heading: 'Titre B',
          body: 'Corps C',
          code: [{ language: 'bash', code: 'ls -la', caption: 'Légende D' }],
        },
      ],
    };
    expect(searchText(fiche)).toBe('Astuce A\nTitre B\nCorps C\nls -la\nLégende D');
  });

  test.each([
    ['generic', generic.fiche],
    ['note', note.fiche],
    ['place', place.fiche],
    ['recipe', recipe.fiche],
    ['resource', resource.fiche],
    ['tech_article', techArticle.fiche],
    ['tip', tip.fiche],
    ['tutorial', tutorial.fiche],
  ])('the example of %s gives a text without its template', (template, fiche) => {
    const text = searchText(fiche);
    expect(text.length).toBeGreaterThan(0);
    expect(text.split('\n')).not.toContain(template);
  });
});
