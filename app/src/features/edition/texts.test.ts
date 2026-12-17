import { NO_BREAK_SPACE } from '@/features/library/itemText';
import { anEdition, anEditionStory } from '@/features/offline/__fixtures__/builders';

import { captionOf, emptyText, eventCount, labelOf, summaryOf } from './texts';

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

test('an edition is summed up by its events and its reading time', () => {
  const edition = anEdition('2026-12-16', { tech: [anEditionStory()], reading_minutes: 6 });

  expect(summaryOf(edition)).toBe('2 événements · 6 min de lecture');
  expect(summaryOf({ ...edition, reading_minutes: null })).toBe('2 événements');
});

test('the colon of a calm day never starts a line', () => {
  const calm = anEdition('2026-12-16', { general: [] });

  expect(emptyText(calm)).toBe(`Un jour calme${NO_BREAK_SPACE}: rien à raconter.`);
});

describe('The caption of an event', () => {
  const caption = (
    overrides: Parameters<typeof anEditionStory>[0],
    place: Parameters<typeof captionOf>[1] = { tech: false, first: true },
  ) => {
    const { strong, rest } = captionOf(anEditionStory(overrides), place);
    return [strong, ...rest];
  };
  const tech = { tech: true, first: true };

  test('the only medium is named, several are counted', () => {
    expect(caption({ articles: media('Octet', 'Octet') })).toEqual([null, 'Octet']);
    expect(caption({ articles: media('Octet', 'La Dune') })).toEqual([null, '2 médias']);
  });

  test('a topic is named, the first event of the section is on the front page', () => {
    const topic = { topic: 'Java et JVM', articles: media('Octet') };
    expect(caption(topic, tech)).toEqual(['Java et JVM', 'À la une', 'Octet']);
    expect(caption(topic, { tech: true, first: false })).toEqual(['Java et JVM', 'Octet']);
    expect(caption({ topic: null, articles: media('Octet') }, tech)).toEqual([null, 'Octet']);
  });

  test('VoiceOver reads the whole title, then the caption', () => {
    const general = anEditionStory({ title: 'Arvenel', importance: 'major' });
    expect(labelOf(general, { tech: false, first: true })).toBe('Arvenel, majeur, 2 médias');
    const java = anEditionStory({ title: 'Brumal 5.0', topic: 'Java et JVM' });
    expect(labelOf(java, tech)).toBe('Brumal 5.0, Java et JVM, à la une, 2 médias');
  });
});
