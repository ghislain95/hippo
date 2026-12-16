import genericExample from '../../../../../docs/prompt/schemas/examples/generic.json';
import noteExample from '../../../../../docs/prompt/schemas/examples/note.json';
import placeExample from '../../../../../docs/prompt/schemas/examples/place.json';
import recipeExample from '../../../../../docs/prompt/schemas/examples/recipe.json';
import resourceExample from '../../../../../docs/prompt/schemas/examples/resource.json';
import techArticleExample from '../../../../../docs/prompt/schemas/examples/tech_article.json';
import tipExample from '../../../../../docs/prompt/schemas/examples/tip.json';
import tutorialExample from '../../../../../docs/prompt/schemas/examples/tutorial.json';

import { templateFor } from './templateFor';

describe('templateFor, the template a fiche is shown by (design D10)', () => {
  test.each([
    ['tech_article', techArticleExample.fiche],
    ['tutorial', tutorialExample.fiche],
    ['generic', genericExample.fiche],
    ['tip', tipExample.fiche],
    ['recipe', recipeExample.fiche],
    ['place', placeExample.fiche],
    ['resource', resourceExample.fiche],
    ['note', noteExample.fiche],
  ])('the %s example is shown by its template', (kind, fiche) => {
    expect(templateFor(fiche)).toEqual({ kind, fiche });
  });

  test.each([
    [
      'a fiche of a template the app does not know (event)',
      { template: 'event', when: 'Samedi', seats: 40 },
    ],
    ['a tip whose warnings is a text', { ...tipExample.fiche, warnings: 'Attention.' }],
    ['a tip whose step is a number', { ...tipExample.fiche, steps: [1] }],
    [
      'a recipe whose ingredients is a text',
      { ...recipeExample.fiche, ingredients: '200 g de pâtes' },
    ],
    ['a recipe whose prep_minutes is a text', { ...recipeExample.fiche, prep_minutes: '5 min' }],
    [
      'a recipe whose ingredient has no quantity member',
      { ...recipeExample.fiche, ingredients: [{ name: 'sel' }] },
    ],
    [
      'a recipe whose ingredient group is a number',
      { ...recipeExample.fiche, ingredients: [{ name: 'sel', quantity: null, group: 1 }] },
    ],
    ['a place whose website is a text', { ...placeExample.fiche, website: 'https://example.com' }],
    [
      'a place whose city is absent',
      (() => {
        const { city: _, ...rest } = placeExample.fiche;
        return rest;
      })(),
    ],
    ['a place whose maps_query is null', { ...placeExample.fiche, maps_query: null }],
    [
      'a resource whose alternative is a text',
      { ...resourceExample.fiche, alternatives: ['sqlite3'] },
    ],
    ['a resource whose url is a number', { ...resourceExample.fiche, url: 42 }],
    ['a note whose leads is null', { ...noteExample.fiche, leads: null }],
    ['a note whose idea is a list', { ...noteExample.fiche, idea: ['Une idée.'] }],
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

  // Every schema of version 1 is closed (`additionalProperties: false`): a member the app does not
  // know, as a later version may add, sends the fiche to the fallback, which hides nothing (RG-41).
  test.each([
    ['tech_article', { ...techArticleExample.fiche, summary: 'Nouveau membre.' }],
    ['tutorial', { ...tutorialExample.fiche, duration: '10 min' }],
    ['generic', { ...genericExample.fiche, links: [] }],
    ['tip', { ...tipExample.fiche, difficulty: 'facile' }],
    ['recipe', { ...recipeExample.fiche, rest_minutes: 30 }],
    ['place', { ...placeExample.fiche, phone: '03 00 00 00 00' }],
    ['resource', { ...resourceExample.fiche, license: 'MIT' }],
    ['note', { ...noteExample.fiche, mood: 'curieux' }],
    [
      'tech_article whose version has another member',
      {
        ...techArticleExample.fiche,
        versions: [{ name: 'Java', version: '21', released: '2023' }],
      },
    ],
    [
      'tech_article whose link has another member',
      {
        ...techArticleExample.fiche,
        links: [{ label: 'Doc', url: 'https://example.com', lang: 'en' }],
      },
    ],
    [
      'generic whose section has another member',
      {
        ...genericExample.fiche,
        sections: [{ heading: 'Titre', body: 'Texte.', image: 'a.png' }],
      },
    ],
    [
      'generic whose code block has another member',
      {
        ...genericExample.fiche,
        sections: [
          {
            heading: 'Titre',
            body: 'Texte.',
            code: [{ language: 'go', code: 'x := 1', caption: null, file: 'main.go' }],
          },
        ],
      },
    ],
    [
      'tutorial whose step has another member',
      {
        ...tutorialExample.fiche,
        steps: [{ title: 'Étape', body: 'Texte.', minutes: 5 }],
      },
    ],
    [
      'recipe whose ingredient has another member',
      {
        ...recipeExample.fiche,
        ingredients: [{ name: 'sel', quantity: null, optional: true }],
      },
    ],
    [
      'resource whose alternative has another member',
      { ...resourceExample.fiche, alternatives: [{ name: 'sqlite3', url: 'https://sqlite.org' }] },
    ],
    [
      'place whose website has another member',
      {
        ...placeExample.fiche,
        website: { label: 'Site', url: 'https://example.com', kind: 'officiel' },
      },
    ],
  ])('a %s with a member outside its schema is shown by the fallback', (_name, fiche) => {
    expect(templateFor(fiche)).toEqual({ kind: 'fallback', fiche });
  });

  describe('free sections (RG-103)', () => {
    const sections = [
      { heading: 'Compatibilité', body: 'Java 21.' },
      { heading: 'Options', body: 'Deux.', code: [{ language: 'yaml', code: 'a: 1' }] },
    ];
    const withSections = [
      ['tutorial', tutorialExample.fiche],
      ['tip', tipExample.fiche],
      ['recipe', recipeExample.fiche],
      ['place', placeExample.fiche],
      ['resource', resourceExample.fiche],
      ['note', noteExample.fiche],
    ] as const;

    test.each(withSections)(
      'a %s accepts a list of sections, even empty, or none',
      (kind, fiche) => {
        const { extra_sections: _, ...none } = { extra_sections: [], ...fiche };
        for (const value of [
          none,
          ...[sections, []].map((s) => ({ ...none, extra_sections: s })),
        ]) {
          expect(templateFor(value)).toEqual({ kind, fiche: value });
        }
      },
    );

    test.each(withSections)('a %s with anything else is shown by the fallback', (_kind, fiche) => {
      for (const unreadable of [
        'Un texte.',
        null,
        { heading: 'Seule', body: 'Sans liste.' },
        ['Un texte.'],
        [{ heading: 'Sans texte' }],
        [{ heading: 'Titre', body: 'Texte.', image: 'a.png' }],
      ]) {
        const value = { ...fiche, extra_sections: unreadable };
        expect(templateFor(value)).toEqual({ kind: 'fallback', fiche: value });
      }
    });

    test.each([
      ['tech_article', techArticleExample.fiche],
      ['generic', genericExample.fiche],
    ])('a %s has none: it is shown by the fallback', (_kind, fiche) => {
      const value = { ...fiche, extra_sections: sections };
      expect(templateFor(value)).toEqual({ kind: 'fallback', fiche: value });
    });
  });

  test('a tutorial without expected result is still a tutorial', () => {
    const fiche = { ...tutorialExample.fiche, expected_result: null };
    expect(templateFor(fiche).kind).toBe('tutorial');
  });

  test('a recipe ingredient without group nor note, and an alternative without note, are accepted', () => {
    const recipe = {
      ...recipeExample.fiche,
      servings: null,
      prep_minutes: null,
      cook_minutes: null,
      ingredients: [
        { name: 'sel', quantity: null },
        { name: 'farine', quantity: '200 g', group: 'Pâte' },
      ],
    };
    const resource = { ...resourceExample.fiche, url: null, alternatives: [{ name: 'sqlite3' }] };
    expect(templateFor(recipe).kind).toBe('recipe');
    expect(templateFor(resource).kind).toBe('resource');
  });

  test('a place with an address and a website is accepted', () => {
    const fiche = {
      ...placeExample.fiche,
      address: '1 rue Exemple, Lille',
      website: { label: 'Site officiel', url: 'https://example.com/cafe' },
    };
    expect(templateFor(fiche).kind).toBe('place');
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
