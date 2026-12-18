// An edition on screen (edition-screen): its titles, its events, its links, its end. On the app's
// real routes and a real copy; every title is fictitious.
import { AccessibilityInfo, Linking } from 'react-native';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { press, styleOf, textOf } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import {
  articlesOf,
  aStory,
  focused,
  inOrder,
  linksIn,
  setFontScale,
  showEdition,
  stories,
  story,
  storyTitles,
  textsShown,
  today,
} from './__fixtures__/edition';

const openURL = () => jest.mocked(Linking.openURL);

beforeEach(() => {
  // Already a mock in React Native's jest setup, which `restoreAllMocks` does not empty.
  openURL().mockReset().mockResolvedValue(undefined);
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

describe('The edition is scanned by its titles and has an end', () => {
  test('An edition is shown by its titles', async () => {
    await showEdition({
      reading_minutes: 6,
      general: [
        aStory('Arvenel vote son budget', { articles: articlesOf('La Dune', 'Octet', 'Le Phare') }),
        aStory('Le marais gagne du terrain'),
      ],
      tech: [aStory('Brumal 5.0 est sorti', { topic: 'Java et JVM' })],
    });

    expect(
      inOrder(
        "L'édition du matin",
        '3 événements · 6 min de lecture',
        'Actualités',
        'Arvenel vote son budget',
        '3 médias',
        'Le marais gagne du terrain',
        'Octet',
        'Ta veille',
        'Brumal 5.0 est sorti',
        "C'est tout pour ce matin",
        'Prochaine édition vers 6 h 15.',
        "J'ai terminé",
      ),
    ).toBe(true);
    expect(today().queryByText(/^Phrase/)).toBeNull();
    expect(today().getByText(/^Hors ligne/)).toBeVisible();
  });

  test('Two articles of one media count for one', async () => {
    await showEdition({
      general: [aStory('Arvenel', { articles: articlesOf('Octet', 'La Dune', 'Octet') })],
    });

    expect(today().getByText('2 médias')).toBeVisible();
  });
});

describe('An event unfolds in place, each sentence with its media', () => {
  test('Each sentence opens its articles', async () => {
    await showEdition({
      general: [
        aStory('Arvenel', {
          articles: articlesOf('La Croix', 'Octet', 'La Dune'),
          sentences: [
            { text: 'Première phrase.', kind: 'fact', sources: [1, 2] },
            { text: 'Seconde phrase.', kind: 'fact', sources: [2] },
          ],
        }),
      ],
    });

    await press(story('Arvenel'));

    const drawn = textsShown();
    expect(drawn.slice(drawn.indexOf('Première phrase.'), drawn.indexOf('La Dune') + 1)).toEqual([
      'Première phrase.',
      'La Croix',
      'Octet',
      'Seconde phrase.',
      'Octet',
      'Aussi dans',
      'La Dune',
    ]);
    await press(today().getAllByRole('link', { name: 'Octet, Titre 2' })[1]!);
    expect(openURL().mock.calls).toEqual([['https://exemple.test/2']]);
  });

  test('Two articles of one media are told apart', async () => {
    await showEdition({
      general: [
        aStory('Arvenel', {
          articles: articlesOf('Octet', 'Octet'),
          sentences: [{ text: 'Une phrase.', kind: 'fact', sources: [1, 2] }],
        }),
      ],
    });

    await press(story('Arvenel'));

    expect(textsShown().slice(textsShown().indexOf('Une phrase.')).slice(0, 3)).toEqual([
      'Une phrase.',
      'Octet',
      'Octet (2)',
    ]);
    expect(linksIn(today())).toEqual(['Octet, Titre 1', 'Octet (2), Titre 2']);
    for (const link of today().getAllByRole('link')) {
      await press(link);
    }
    expect(openURL().mock.calls).toEqual([['https://exemple.test/1'], ['https://exemple.test/2']]);
  });

  test('An event without text shows its titles and links', async () => {
    const media = Array.from({ length: 13 }, (_, i) => `Média ${i + 1}`);
    await showEdition({
      general: [aStory('Arvenel', { sentences: [], articles: articlesOf(...media) })],
    });

    await press(story('Arvenel'));

    expect(linksIn(today())).toEqual(media.map((name, i) => `${name}, Titre ${i + 1}`));
    for (const [i, name] of media.entries()) {
      expect(today().getByText(`Titre ${i + 1}`)).toBeVisible();
      expect(today().getByText(name)).toBeVisible();
    }
    expect(today().queryByText('Aussi dans')).toBeNull();
    await press(today().getByRole('link', { name: 'Média 13, Titre 13' }));
    expect(openURL().mock.calls).toEqual([['https://exemple.test/13']]);
  });

  test('Unfolding an event leaves the others', async () => {
    await showEdition({ general: stories(2) });
    const unfolded = () =>
      ['Actualité 1', 'Actualité 2'].filter(
        (title) => today().queryByText(`Phrase de ${title}.`) !== null,
      );

    await press(story('Actualité 1'));
    await press(story('Actualité 2'));
    expect(unfolded()).toEqual(['Actualité 1', 'Actualité 2']);
    await press(story('Actualité 1'));

    expect(unfolded()).toEqual(['Actualité 2']);
  });
});

describe('The importance is told soberly, the topic always', () => {
  test('Only the two highest levels are written', async () => {
    const levels = ['major', 'important', 'notable', 'info', null, 'cosmic'];
    await showEdition({
      general: levels.map((importance, i) =>
        // A level out of the contract, as a newer server may answer.
        aStory(`Actualité ${i + 1}`, { importance: importance as 'major' }),
      ),
    });

    expect(today().getAllByTestId('edition-story-caption').map(textOfNode)).toEqual([
      'Majeur · Octet',
      'Important · Octet',
      'Octet',
      'Octet',
      'Octet',
      'Octet',
    ]);
  });

  test('A tech event shows its topic', async () => {
    await showEdition({
      general: [],
      tech: [
        aStory('Brumal', { topic: 'Java et JVM' }),
        aStory('Silex', { topic: 'Bases de données' }),
      ],
    });

    expect(today().getAllByTestId('edition-story-caption').map(textOfNode)).toEqual([
      'Java et JVM · À la une · Octet',
      'Bases de données · Octet',
    ]);
  });

  test('A tech watch without topics has no front page', async () => {
    await showEdition({ tech: [aStory('Brumal', { topic: null, sentences: [] })] });

    expect(today().queryByText(/À la une/)).toBeNull();
  });
});

describe('A surplus is folded, never thrown away', () => {
  test('A busy day folds its surplus', async () => {
    await showEdition({ general: stories(9), tech: stories(8, 'Outil') });
    const shown = (name: string) => storyTitles().filter((title) => title.startsWith(name)).length;

    expect([shown('Actualité'), shown('Outil')]).toEqual([6, 4]);
    expect(today().getByRole('button', { name: 'Voir les 4 autres' })).toBeVisible();
    await press(today().getByRole('button', { name: 'Voir les 3 autres' }));

    expect([shown('Actualité'), shown('Outil')]).toEqual([9, 4]);
    expect(storyTitles().slice(0, 9)).toEqual(stories(9).map(({ title }) => title));
    expect(today().queryByRole('button', { name: 'Voir les 3 autres' })).toBeNull();
    // Its button is gone: VoiceOver goes on from the first event it showed.
    expect(focused()).toEqual(['Actualité 7, Octet']);
  });

  test('One event more is shown', async () => {
    await showEdition({ general: stories(7) });

    expect(storyTitles()).toHaveLength(7);
    expect(today().queryByText(/^Voir/)).toBeNull();
  });
});

describe('What is missing is said without filling', () => {
  test('A poor day is short and says so', async () => {
    await showEdition({ general: stories(1), tech: [], reading_minutes: 1 });

    expect(today().getByText('1 événement · 1 min de lecture')).toBeVisible();
    expect(inOrder('Ta veille', "Rien d'utile à tes thèmes.")).toBe(true);
    expect(today().queryByText('Les titres seuls, sans texte rédigé.')).toBeNull();
  });

  test('a day without general news says so', async () => {
    await showEdition({ general: [], tech: stories(1, 'Outil') });

    expect(inOrder('Actualités', 'Rien de marquant.', 'Ta veille', 'Outil 1')).toBe(true);
  });

  test('An edition of titles says so', async () => {
    await showEdition({
      general: stories(2),
      tech: stories(2, 'Outil').map((event) => ({ ...event, sentences: [] })),
    });

    expect(today().getAllByText('Les titres seuls, sans texte rédigé.')).toHaveLength(1);
    expect(inOrder('Ta veille', 'Les titres seuls, sans texte rédigé.', 'Outil 1')).toBe(true);
  });

  test('An empty edition has nothing to finish', async () => {
    const empty = { general: [], tech: [], reading_minutes: null };
    for (const [edition, text] of [
      [empty, 'Un jour calme : rien à raconter.'],
      [{ ...empty, sources_failed: true }, "Les sources n'ont pas pu être lues."],
    ] as const) {
      await showEdition({ ...edition, general: [], tech: [] });

      expect(today().getByText(text)).toBeVisible();
      for (const absent of ["J'ai terminé", 'Actualités', "C'est tout pour ce matin"]) {
        expect(today().queryByText(absent)).toBeNull();
      }
    }
  });
});

describe('Only web links are opened', () => {
  test.each([['with sentences'], ['without']])(
    'Another kind of link is not a link: %s',
    async (kind) => {
      const links = ['javascript:alert(1)', 'tel:15', 'HTTPS://octet.example.com/a'];
      const articles = articlesOf('Alpha', 'Beta', 'Gamma').map((article, i) => ({
        ...article,
        url: links[i]!,
      }));
      const sentences =
        kind === 'without'
          ? []
          : [{ text: 'Une phrase.', kind: 'fact' as const, sources: [1, 2, 3] }];
      await showEdition({ general: [aStory('Arvenel', { articles, sentences })] });

      await press(story('Arvenel'));
      for (const name of ['Alpha', 'Beta', 'Gamma']) {
        await press(today().getByText(name));
      }

      expect(linksIn(today())).toEqual(['Gamma, Titre 3']);
      expect(openURL().mock.calls).toEqual([['HTTPS://octet.example.com/a']]);
    },
  );

  test('A link that cannot be opened says so', async () => {
    const printed = captureConsole();
    openURL().mockRejectedValue(new Error('Unable to open URL: https://exemple.test/1'));
    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await showEdition({ general: stories(2) });
    await press(story('Actualité 1'));

    await press(today().getByRole('link', { name: 'Octet, Titre 1' }));

    const text = "Impossible d'ouvrir l'article.";
    expect(today().getByRole('alert')).toHaveTextContent(text);
    expect(inOrder('Phrase de Actualité 1.', text, 'Actualité 2')).toBe(true);
    expect(announced).toHaveBeenCalledWith(text);
    expect(printed()).not.toContain('exemple.test');

    openURL().mockResolvedValue(undefined);
    await press(today().getByRole('link', { name: 'Octet, Titre 1' }));
    expect(today().queryByRole('alert')).toBeNull();
  });
});

describe('The edition is usable with VoiceOver and at any text size', () => {
  const LONG = `${'Arvenel et le marais '.repeat(14)}enfin.`;

  test('An event is one button that tells its state', async () => {
    const media = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'];
    await showEdition({
      general: [aStory(LONG, { importance: 'important', articles: articlesOf(...media) })],
    });
    const event = () => today().getByRole('button', { name: `${LONG}, important, 5 médias` });

    expect(LONG).toHaveLength(300);
    expect(event()).toBeCollapsed();
    await press(event());
    expect(event()).toBeExpanded();
  });

  test('A link says where it goes', async () => {
    await showEdition({
      general: [
        aStory('Arvenel', {
          articles: [
            {
              media: 'Octet',
              title: 'Le marais gagne du terrain',
              url: 'https://octet.example/marais',
              link_only: true,
            },
          ],
        }),
      ],
    });
    await press(story('Arvenel'));

    expect(today().getByRole('link', { name: 'Octet, Le marais gagne du terrain' })).toBeVisible();
  });

  test('A long title is whole where it is read', async () => {
    await showEdition({ general: [aStory(LONG)] });
    const lines = () => today().getByTestId('edition-story-title').props.numberOfLines;

    expect(lines()).toBe(4);
    await press(story(LONG));
    expect(lines()).toBeUndefined();
    await press(story(LONG));
    await setFontScale(2);
    expect(lines()).toBeUndefined();
  });

  test('the title of the edition is smaller at the accessibility sizes, to hold in the width', async () => {
    await showEdition({ general: stories(1) });
    const size = () => styleOf(today().getByText("L'édition du matin")).fontSize;

    expect(size()).toBe(tokens.textSizes.heading);
    await setFontScale(2);
    expect(size()).toBe(tokens.textSizes.subheading);
  });

  test('the media of a sentence wrap', async () => {
    await showEdition({
      general: [aStory('Arvenel', { articles: articlesOf('Octet', 'La Dune') })],
    });
    await press(story('Arvenel'));

    const rows = today().getAllByTestId('edition-sources');
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(styleOf(row)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    }
  });

  test('Every control of the edition is tall enough', async () => {
    const [first, ...others] = stories(9);
    await showEdition([
      anEdition('2026-12-16', {
        general: [
          { ...first!, articles: articlesOf('Octet', 'La Dune') },
          { ...others[0]!, sentences: [] },
          ...others.slice(1),
        ],
      }),
      anEdition('2026-12-15'),
    ]);
    await press(story('Actualité 1'));
    await press(story('Actualité 2'));

    const named = ['Voir les 3 autres', "J'ai terminé", 'Matins précédents', 'Régler ta veille'];
    const controls = [
      ...storyTitles().map(story),
      ...today().getAllByRole('link'),
      ...named.map((name) => today().getByRole('button', { name })),
    ];
    expect(controls).toHaveLength(6 + 3 + 4);
    for (const control of controls) {
      expect(Number(styleOf(control).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    }
  });

  test('the titles of the block and of its sections are headers', async () => {
    await showEdition({ general: stories(1), tech: stories(1, 'Outil') });

    for (const name of ["L'édition du matin", 'Actualités', 'Ta veille']) {
      expect(today().getByRole('header', { name })).toBeVisible();
    }
  });
});

function textOfNode(node: Parameters<typeof textOf>[0]): string {
  return textOf(node).replaceAll(' ', ' ');
}
