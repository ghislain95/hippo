// The templates of the fiche, one render test each on the example of its type (app/CLAUDE.md), and
// their fallback, on the app's real routes (item-fiche design D10, D17).
import { getDefaultNormalizer, screen, within } from 'expo-router/testing-library';

import {
  anAnalysedItem,
  ficheLines,
  genericExample,
  openFiche,
  techArticleFiche,
  tutorialFiche,
} from '@/features/fiche/__fixtures__/fiche';
import { recipeFiche } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { clipboardTexts, press, screenText, settle, styleOf, textOf } from '@/testing/renderApp';
import { themeFor } from '@/ui/theme/theme';

/** Compares a text as stored: spaces, tabs and line breaks kept. */
const verbatim = { normalizer: getDefaultNormalizer({ trim: false, collapseWhitespace: false }) };

const template = () => screen.getByTestId('fiche-template');
const templateText = () => screenText(template());

/** Every text of the fiche is in the screen's text. */
function expectWhole(fiche: unknown): void {
  const shown = templateText();
  for (const line of ficheLines(fiche)) {
    expect(shown).toContain(line);
  }
}

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The tech_article template shows every part of its fiche', () => {
  test('A tech_article fiche is shown whole', async () => {
    const fiche = techArticleFiche();
    await openFiche([anAnalysedItem(fiche, { title: 'Spring Boot 3.2' })]);

    expectWhole(fiche);
    expect(screen.getAllByTestId('fiche-version').map((badge) => screenText(badge))).toEqual([
      'Spring Boot 3.2',
      'Java 21',
    ]);
    const [block] = screen.getAllByTestId('code-block');
    expect(within(block!).getByText('spring.threads.virtual.enabled=true', verbatim)).toBeVisible();
    for (const heading of ['TL;DR', 'Ce qui change', 'Pièges', 'Liens']) {
      expect(within(template()).getByRole('header', { name: heading })).toBeVisible();
    }
  });

  test('An empty list of a tech_article has no heading', async () => {
    await openFiche([anAnalysedItem({ ...techArticleFiche(), pitfalls: [], links: [] })]);

    expect(within(template()).getByText('Ce qui change')).toBeVisible();
    expect(screen.queryByText('Pièges')).toBeNull();
    expect(screen.queryByText('Liens')).toBeNull();
  });
});

describe('The tutorial template shows every part of its fiche', () => {
  test('A tutorial fiche is shown whole', async () => {
    const fiche = tutorialFiche();
    await openFiche([anAnalysedItem(fiche, { title: 'Healthcheck' })]);

    expectWhole(fiche);
    expect(screen.getAllByTestId('fiche-step-number').map((n) => textOf(n))).toEqual(['1', '2']);
    const [block] = screen.getAllByTestId('code-block');
    expect(within(block!).getByText(fiche.steps[0]!.code![0]!.code, verbatim)).toBeVisible();
    for (const heading of ['Objectif', 'Prérequis', 'Étapes', 'Résultat attendu', 'Dépannage']) {
      expect(within(template()).getByRole('header', { name: heading })).toBeVisible();
    }
  });

  test('A tutorial without expected result has no such heading', async () => {
    await openFiche([anAnalysedItem({ ...tutorialFiche(), expected_result: null })]);

    expect(within(template()).getByText('Objectif')).toBeVisible();
    expect(screen.queryByText('Résultat attendu')).toBeNull();
  });
});

describe('The generic template shows every part of its fiche', () => {
  test('A generic fiche is shown whole', async () => {
    const fiche = genericExample();
    await openFiche([anAnalysedItem(fiche, { title: 'Conférence Go' })]);

    expectWhole(fiche);
    const shown = templateText();
    expect(shown.indexOf('Points clés')).toBeGreaterThan(shown.indexOf('Programme'));
    expect(shown.indexOf('Programme')).toBeGreaterThan(-1);
  });
});

describe('Any other fiche falls back without hiding anything', () => {
  test('A recipe fiche is shown by the fallback', async () => {
    await openFiche([anAnalysedItem(recipeFiche, { title: 'Pâtes au citron' })]);

    // Every string and number, in the fiche's order, the template's name left out.
    const expected: string[] = [];
    const walk = (value: unknown, root: boolean): void => {
      if (typeof value === 'string' || typeof value === 'number') {
        expected.push(String(value));
      } else if (Array.isArray(value)) {
        value.forEach((element) => walk(element, false));
      } else if (value !== null && typeof value === 'object') {
        Object.entries(value).forEach(([key, member]) => {
          if (!(root && key === 'template')) {
            walk(member, false);
          }
        });
      }
    };
    walk(recipeFiche, true);
    const shown = templateText();
    let from = 0;
    for (const text of expected) {
      const at = shown.indexOf(text, from);
      expect([text, at]).not.toEqual([text, -1]);
      from = at + text.length;
    }
    expect(shown).not.toContain('recipe');
  });

  test('A fiche the app cannot read is shown by the fallback', async () => {
    const broken = { ...techArticleFiche(), details: 'Un texte au lieu d’une liste de sections.' };
    await openFiche([anAnalysedItem(broken)]);

    expectWhole(broken);
    expect(screen.queryByText(/erreur/i)).toBeNull();
  });
});

describe('Inline formatting is shown without its marks', () => {
  test('Bold and inline code lose their marks only', async () => {
    const summary = 'Il faut **Java 21** dans `application.properties`, pas `*` seul.';
    await openFiche([
      anAnalysedItem({ template: 'generic', summary, sections: [], key_points: [] }),
    ]);
    const { fonts } = themeFor('light');

    expect(templateText()).toContain('Il faut Java 21 dans application.properties, pas * seul.');
    expect(templateText()).not.toMatch(/\*\*|`/);
    expect(styleOf(within(template()).getByText('Java 21'))).toMatchObject({ fontWeight: '700' });
    for (const code of ['application.properties', '*']) {
      expect(styleOf(within(template()).getByText(code))).toMatchObject({
        fontFamily: fonts.mono,
      });
    }
    expect(styleOf(within(template()).getByText('Java 21')).fontFamily).not.toBe(fonts.mono);
  });
});

describe('A code block is verbatim and copyable', () => {
  const code = `  key: a\n\tvalue: b\n${'x'.repeat(300)}`;
  const withCode = () =>
    anAnalysedItem({
      template: 'generic',
      summary: 'Résumé.',
      sections: [
        {
          heading: 'Configuration',
          body: 'Le fichier.',
          code: [{ language: 'yaml', code, caption: 'Le fichier entier.' }],
        },
      ],
      key_points: [],
    });

  test('A code block keeps its code verbatim', async () => {
    await openFiche([withCode()]);
    const block = within(screen.getByTestId('code-block'));

    expect(block.getByText('yaml')).toBeVisible();
    expect(block.getByText('Le fichier entier.')).toBeVisible();
    const text = block.getByText(code, verbatim);
    expect(text).toBeVisible();
    expect(text.props.numberOfLines).toBeUndefined();
    // Never wrapped: its line runs in a scroll view of its own, sideways.
    let parent = text.parent;
    while (parent !== null && parent.props.horizontal !== true) {
      parent = parent.parent;
    }
    expect(parent).not.toBeNull();
    expect(text.props.selectable).toBe(true);
  });

  test('Copier copies the exact code', async () => {
    await openFiche([withCode()]);
    const block = within(screen.getByTestId('code-block'));

    await press(block.getByRole('button', { name: 'Copier le code' }));

    expect(clipboardTexts()).toEqual([code]);
    expect(block.getByText('Copié')).toBeVisible();
    await settle(2_000);
    expect(block.getByText('Copier')).toBeVisible();
    expect(block.queryByText('Copié')).toBeNull();
  });
});
