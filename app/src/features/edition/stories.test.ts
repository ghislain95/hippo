import { anEditionStory, type EditionStory } from '@/features/offline/__fixtures__/builders';

import { articlesOf, mediaOf, otherArticles, sentencesOf, surplusOf } from './stories';

/** An event told by these media, one article each, and by sentences of these sources. */
function aStory(media: string[], ...sources: number[][]): EditionStory {
  return anEditionStory({
    articles: media.map((name, i) => ({
      media: name,
      title: `Titre ${i + 1}`,
      url: `https://exemple.test/${i + 1}`,
      link_only: false,
    })),
    sentences: sources.map((cited, i) => ({
      text: `Phrase ${i + 1}.`,
      kind: 'fact',
      sources: cited,
    })),
  });
}

describe('What an event is told by', () => {
  test('a medium counts once, in the order of the articles', () => {
    expect(mediaOf(aStory(['Octet', 'La Dune', 'Octet']))).toEqual(['Octet', 'La Dune']);
  });

  test('two articles of one medium keep their own name everywhere in the event', () => {
    const story = aStory(['Octet', 'La Dune', 'Octet', 'Octet'], [1, 3], [3]);

    expect(articlesOf(story).map(({ name }) => name)).toEqual([
      'Octet',
      'La Dune',
      'Octet (2)',
      'Octet (3)',
    ]);
    expect(sentencesOf(story).map(({ articles }) => articles.map(({ name }) => name))).toEqual([
      ['Octet', 'Octet (2)'],
      ['Octet (2)'],
    ]);
    expect(otherArticles(story).map(({ name }) => name)).toEqual(['La Dune', 'Octet (3)']);
  });

  test('a source named twice is shown once, one that is no article not at all', () => {
    const [sentence] = sentencesOf(aStory(['Octet', 'La Dune'], [2, 2, 0, 3]));

    expect(sentence?.articles.map(({ name }) => name)).toEqual(['La Dune']);
  });

  test('without any sentence, no article is said to be beside them', () => {
    expect(otherArticles(aStory(['Octet']))).toEqual([]);
  });
});

test.each([
  [5, 0],
  [6, 0],
  [7, 0],
  [8, 2],
  [9, 3],
])('of %d events beyond 6, %d are folded', (count, folded) => {
  expect(surplusOf(count, 6)).toBe(folded);
});
