import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { anEdition, anEditionStory } from '@/features/offline/__fixtures__/builders';

import {
  emptyText,
  eventCount,
  labelOf,
  mediaListText,
  mediaText,
  overlineOf,
  summaryOf as summary,
  tagLabel,
  tagText,
  writtenByText,
} from './texts';

const media = (...names: string[]) =>
  names.map((name) => ({
    media: name,
    title: 'Titre',
    url: 'https://exemple.test',
    link_only: false,
  }));

test.each([
  [0, 'Aucun événement'],
  [1, '1 événement'],
  [2, '2 événements'],
])('%d is written « %s »', (count, text) => {
  expect(eventCount(count)).toBe(text);
});

test('an edition is summed up by its events, its reading time and its unread ones', () => {
  const edition = anEdition('2026-12-16', { tech: [anEditionStory()], reading_minutes: 6 });
  const summaryOf = (...args: Parameters<typeof summary>) =>
    summary(...args).replaceAll(NO_BREAK_SPACE, ' ');

  expect(summaryOf(edition, 2)).toBe('2 événements · 6 min · 2 non lues');
  expect(summaryOf(edition, 1)).toBe('2 événements · 6 min · 1 non lue');
  expect(summaryOf(edition, 0)).toBe('2 événements · 6 min');
  expect(summaryOf({ ...edition, reading_minutes: null }, 2)).toBe('2 événements · 2 non lues');
});

test('the colon of a calm day never starts a line', () => {
  const calm = anEdition('2026-12-16', { general: [] });

  expect(emptyText(calm)).toBe(`Un jour calme${NO_BREAK_SPACE}: rien à raconter.`);
});

describe('The line of an event', () => {
  const tech = { tech: true, first: true };
  const words = (...args: Parameters<typeof overlineOf>) =>
    overlineOf(...args).map(({ text, colour }) => `${text} (${colour})`);

  test('the only medium is named, several are counted', () => {
    expect(mediaText(anEditionStory({ articles: media('Octet', 'Octet') }))).toBe('Octet');
    expect(mediaText(anEditionStory({ articles: media('Octet', 'La Dune') }))).toBe(
      `2${NO_BREAK_SPACE}médias`,
    );
  });

  test('the two highest levels are told above the title, in their colour', () => {
    const general = { tech: false, first: true };
    expect(words(anEditionStory({ importance: 'major' }), general)).toEqual(['Majeur (danger)']);
    expect(words(anEditionStory({ importance: 'important' }), general)).toEqual([
      'Important (warning)',
    ]);
    expect(words(anEditionStory({ importance: 'notable' }), general)).toEqual([]);
  });

  test('a topic is named, the first event of the section is on the front page', () => {
    const topic = anEditionStory({ topic: 'Java et JVM' });
    expect(words(topic, tech)).toEqual(['Java et JVM (accent)', 'À la une (textMuted)']);
    expect(words(topic, { tech: true, first: false })).toEqual(['Java et JVM (accent)']);
    expect(words(anEditionStory({ topic: null }), tech)).toEqual([]);
  });

  test('a next step tells what it brings', () => {
    expect(words(anEditionStory(), tech, 'Du nouveau depuis hier')).toEqual([
      'Du nouveau depuis hier (accent)',
    ]);
  });

  test('VoiceOver reads the whole title, then all the line shows, and whether it is read', () => {
    const general = anEditionStory({ title: 'Arvenel', importance: 'major' });
    expect(labelOf(general, { tech: false, first: true }, { unread: true })).toBe(
      `Arvenel, majeur, 2${NO_BREAK_SPACE}médias, non lue`,
    );
    const java = anEditionStory({ title: 'Brumal 5.0', topic: 'Java et JVM' });
    expect(labelOf(java, tech, { followed: 'Suivie', kept: 'Gardée' })).toBe(
      `Brumal 5.0, Java et JVM, à la une, 2${NO_BREAK_SPACE}médias, suivie, gardée`,
    );
  });
});

describe('The screen of an event says who wrote it and what the AI read', () => {
  const plain = (text: string) => text.replaceAll(NO_BREAK_SPACE, ' ');

  test('the box names how many media, one in the singular', () => {
    expect(plain(writtenByText(1))).toBe(
      "Résumé rédigé par l'IA d'après 1 média. Elle peut se tromper : chaque phrase renvoie à ses articles.",
    );
  });

  test('a tag names the first medium and counts the others', () => {
    expect(['Octet', 'La Dune +1', 'La Dune +2'].map(plain)).toEqual(
      [
        tagText(['Octet']),
        tagText(['La Dune', 'Octet']),
        tagText(['La Dune', 'Octet', 'Le Cap']),
      ].map(plain),
    );
  });

  test('the label of a tag starts with its text, then names the other media', () => {
    expect(
      [
        tagLabel(['Octet']),
        tagLabel(['La Dune', 'Le Marais']),
        tagLabel(['La Dune', 'Octet', 'Le Cap']),
      ].map(plain),
    ).toEqual(['Octet', 'La Dune +1, avec Le Marais', 'La Dune +2, avec Octet et Le Cap']);
  });

  test.each([
    [3, 2, "Les 3 médias · 2 lus par l'IA"],
    [2, 1, "Les 2 médias · 1 lu par l'IA"],
    [2, 0, "Les 2 médias · aucun lu par l'IA"],
    [1, 1, "Le média · lu par l'IA"],
    [1, 0, "Le média · pas lu par l'IA"],
    [4, null, 'Les 4 médias'],
  ])('the list of %s media, %s read by the AI', (count, read, text) => {
    expect(plain(mediaListText(count, read))).toBe(text);
  });
});
