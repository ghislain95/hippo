// What the fiche shows of its web supplement (RG-143, RG-145, web-supplement design D13). Pure; the
// tools and their sites are invented.
import { aWebSupplement, beforeWebSupplements } from '@/features/offline/__fixtures__/builders';

import { anAnalysedItem, genericExample } from './__fixtures__/fiche';
import { plainSpaces } from './texts';
import { supplementOf } from './supplement';

type Sentence = ReturnType<typeof aWebSupplement>['sentences'][number];

const page = (site: string, path = ''): Sentence['sources'][number] => ({
  site,
  url: `https://${site}/${path}`,
});
/** What is shown of an item whose supplement is one sentence cited from `sources`. */
const shownWith = (...sources: Sentence['sources']) =>
  supplementOf(
    anAnalysedItem(genericExample(), {
      web_supplement: aWebSupplement({ sentences: [{ text: 'Orane est libre.', sources }] }),
    }),
    [],
  )?.sentences[0];

describe('The supplement of an item', () => {
  const item = anAnalysedItem(genericExample(), { web_supplement: aWebSupplement() });

  test('says who wrote it and when, then each sentence with its pages', () => {
    const shown = supplementOf(item, []);

    expect(shown?.origin).toBe("Recherché et écrit par l'IA le 22 décembre 2026");
    expect(shown?.sentences).toEqual([
      {
        text: 'Orane est sous licence MIT.',
        lead: expect.stringMatching(/^Source\s: $/),
        pages: [
          {
            url: 'https://orane.example/licence',
            text: 'orane.example',
            label: 'Source : orane.example, ouvre le navigateur',
          },
        ],
      },
    ]);
  });

  test('is nothing without one, without the member, without a sentence or without a fiche', () => {
    expect(supplementOf({ ...item, web_supplement: null }, [])).toBeNull();
    expect(supplementOf(beforeWebSupplements(item), [])).toBeNull();
    expect(
      supplementOf({ ...item, web_supplement: aWebSupplement({ sentences: [] }) }, []),
    ).toBeNull();
    expect(supplementOf({ ...item, fiche: undefined }, [])).toBeNull();
  });

  test('is nothing once removed, and stays on the other items', () => {
    expect(supplementOf(item, [item.id])).toBeNull();
    expect(supplementOf(item, ['01JB8Z6Q4M1X2Y3Z4A00000000'])).not.toBeNull();
  });

  test('a date that cannot be read is left out, not the supplement', () => {
    const shown = supplementOf(
      { ...item, web_supplement: aWebSupplement({ searched_at: 'hier' }) },
      [],
    );

    expect(shown?.origin).toBe("Recherché et écrit par l'IA");
    expect(shown?.sentences).toHaveLength(1);
  });
});

describe('The pages of a sentence', () => {
  test('several are named in their order, and read each as a source', () => {
    const sentence = shownWith(page('orane.example'), page('tyl.example'));

    expect(plainSpaces(sentence?.lead ?? '')).toBe('Sources : ');
    expect(sentence?.pages.map(({ text, label }) => [text, label])).toEqual([
      ['orane.example', 'Source : orane.example, ouvre le navigateur'],
      ['tyl.example', 'Source : tyl.example, ouvre le navigateur'],
    ]);
  });

  test('two pages of the same site are told apart, for the eye and for VoiceOver', () => {
    const sentence = shownWith(
      page('orane.example', 'licence'),
      page('tyl.example'),
      page('orane.example', 'prix'),
    );

    expect(sentence?.pages.map(({ text, label }) => [plainSpaces(text), label])).toEqual([
      ['orane.example (1)', 'Source : orane.example, page 1 sur 2, ouvre le navigateur'],
      ['tyl.example', 'Source : tyl.example, ouvre le navigateur'],
      ['orane.example (2)', 'Source : orane.example, page 2 sur 2, ouvre le navigateur'],
    ]);
  });

  test.each(['javascript:alert(1)', 'ftp://orane.example/a', 'orane.example', ''])(
    'an address that is not a web page (« %s ») is not one to open, nor said to be',
    (url) => {
      expect(shownWith({ site: 'orane.example', url })?.pages).toEqual([
        { url: null, text: 'orane.example', label: 'Source : orane.example' },
      ]);
    },
  );
});
