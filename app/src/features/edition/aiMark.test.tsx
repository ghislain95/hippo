// Which media accept the AI, and who wrote the text of an event (edition-screen, news-keep design
// D8). On the app's real routes and a real copy.
import { tearDown } from '@/features/offline/__fixtures__/harness';
import type { EditionStory } from '@/features/offline/__fixtures__/builders';
import { press } from '@/testing/renderApp';

import { aStory, linksIn, setFontScale, showEdition, story, top } from './__fixtures__/edition';
import { accepts, arvenel, offers, refuses, says } from './__fixtures__/keep';

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const MEANING = "Média qui accepte l'IA";
const marksIn = (root: ReturnType<typeof story>) =>
  root.queryAll((node) => /SymbolModule/.test(node.type) && node.props.name === 'sparkles');
const marks = () => marksIn(top().getByTestId('edition')).length;

describe('The media that accept the AI are marked', () => {
  test('The mark tells the media that accept the AI', async () => {
    await showEdition({ general: [arvenel([accepts('Octet'), refuses('Le Cap')])] });

    await press(story('Arvenel'));

    const [octet, cap] = ["Octet, accepte l'IA, Titre de Octet", 'Le Cap, Titre de Le Cap'];
    expect(linksIn(top())).toEqual([octet, cap]);
    expect(marksIn(top().getByRole('link', { name: octet }))).toHaveLength(1);
    expect(marksIn(top().getByRole('link', { name: cap }))).toHaveLength(0);
    expect(says(MEANING)).toBe(true);
    // Beside « Octet », and in its meaning.
    expect(marks()).toBe(2);
  });

  test('A server that does not tell it shows no mark', async () => {
    const untold = [accepts('Octet'), accepts('La Dune')].map(
      ({ link_only: _, ...article }) => article,
    ) as EditionStory['articles'];
    await showEdition({ general: [arvenel(untold, [1])] });

    await press(story('Arvenel'));

    expect(marks()).toBe(0);
    expect([says(MEANING), offers('Garder')]).toEqual([false, false]);
    expect(says('Phrase 1.')).toBe(true);
    expect(linksIn(top())).toEqual(['Octet, Titre de Octet', 'La Dune, Titre de La Dune']);
  });

  test('without any medium that accepts the AI, no mark is explained', async () => {
    await showEdition({ general: [arvenel([refuses('Le Cap')])] });

    expect(says(MEANING)).toBe(false);
  });

  test('an article that is no web link is marked too, and read as one text', async () => {
    await showEdition({ general: [arvenel([{ ...accepts('Octet'), url: 'tel:15' }])] });

    await press(story('Arvenel'));

    expect(linksIn(top())).toEqual([]);
    expect(top().getByLabelText("Octet, accepte l'IA, Titre de Octet")).toBeVisible();
    expect(offers('Garder')).toBe(false);
  });
});

describe('An unfolded event says who wrote its text', () => {
  test('A text of the AI says so, titles of the media too', async () => {
    const byAi = "Texte rédigé par l'IA à partir des médias cités.";
    const titles = "Titres des médias, sans texte de l'IA.";
    await showEdition({
      general: [
        arvenel([accepts('Octet')]),
        aStory('Corval', { sentences: [], articles: [accepts('La Dune')] }),
      ],
    });
    expect([says(byAi), says(titles)]).toEqual([false, false]);

    await press(story('Arvenel'));
    expect([says(byAi), says(titles)]).toEqual([true, false]);
    await press(story('Arvenel'));
    await press(story('Corval'));

    expect([says(byAi), says(titles)]).toEqual([false, true]);
  });
});
