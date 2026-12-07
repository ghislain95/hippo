import genericExample from '../../../../../docs/prompt/schemas/examples/generic.json';
import noteExample from '../../../../../docs/prompt/schemas/examples/note.json';
import recipeExample from '../../../../../docs/prompt/schemas/examples/recipe.json';
import techArticleExample from '../../../../../docs/prompt/schemas/examples/tech_article.json';
import tipExample from '../../../../../docs/prompt/schemas/examples/tip.json';
import tutorialExample from '../../../../../docs/prompt/schemas/examples/tutorial.json';

import { templateFor } from './templateFor';

describe('templateFor, the template a fiche is shown by (design D10)', () => {
  test.each([
    ['tech_article', techArticleExample.fiche],
    ['tutorial', tutorialExample.fiche],
    ['generic', genericExample.fiche],
  ])('the %s example is shown by its template', (kind, fiche) => {
    expect(templateFor(fiche)).toEqual({ kind, fiche });
  });

  test.each([
    ['recipe', recipeExample.fiche],
    ['tip', tipExample.fiche],
    ['note', noteExample.fiche],
    [
      "a proposed type's generic-shaped fiche with another template",
      { ...genericExample.fiche, template: 'guide_video' },
    ],
    [
      'a tech_article whose details is a string',
      { ...techArticleExample.fiche, details: 'Un texte au lieu des sections.' },
    ],
    [
      'a tech_article without its pitfalls',
      (() => {
        const { pitfalls: _, ...rest } = techArticleExample.fiche;
        return rest;
      })(),
    ],
    [
      'a tutorial whose step has a code block without code',
      {
        ...tutorialExample.fiche,
        steps: [{ title: 'Étape', body: 'Texte.', code: [{ language: 'yaml' }] }],
      },
    ],
    ['a generic whose key point is a number', { ...genericExample.fiche, key_points: [42] }],
    ['null', null],
    ['a text', 'tech_article'],
  ])('%s is shown by the fallback', (_name, fiche) => {
    expect(templateFor(fiche)).toEqual({ kind: 'fallback', fiche });
  });

  test('a tutorial without expected result is still a tutorial', () => {
    const fiche = { ...tutorialExample.fiche, expected_result: null };
    expect(templateFor(fiche).kind).toBe('tutorial');
  });

  test('a section without code and a code block without caption are accepted', () => {
    const fiche = {
      template: 'generic',
      summary: 'Résumé.',
      sections: [
        { heading: 'Sans code', body: 'Texte.' },
        { heading: 'Avec code', body: 'Texte.', code: [{ language: 'go', code: 'x := 1' }] },
      ],
      key_points: [],
    };
    expect(templateFor(fiche).kind).toBe('generic');
  });
});
