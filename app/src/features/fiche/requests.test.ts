// What a fiche shows of the requests of its note (RG-81, RG-145, RG-158, capture-note design D22,
// D23). Pure; the tools, their sites and their sentences are invented.
import { genericExample } from '@/features/fiche/__fixtures__/fiche';
import {
  aComparison,
  anAnswer,
  anItem,
  aSearch,
  beforeRequests,
  type Item,
  type NoteRequest,
} from '@/features/offline/__fixtures__/builders';

import { requestsOf, standingText, type RemovedAnswer } from './requests';
import { comparedRowLabel } from './texts';

const QUESTION = 'Quelles alternatives à Fictor existent en 2026 ?';
const AT = '2026-12-26T09:00:00Z';
const PARLOTTE = { item_id: 'P', rows: [{ aspect: 'Prix', here: '12 € par mois', other: '' }] };
const DICTO = { item_id: 'D', rows: [{ aspect: 'Prix', here: '12 € par mois', other: 'Gratuit' }] };
const TITLES = { P: 'Parlotte, dictée vocale', D: 'Dicto' };

/** What the fiche of an item with these requests shows. */
const shown = (
  requests: NoteRequest[],
  {
    removed = [],
    otherTitles = TITLES,
    ...overrides
  }: Partial<Item> & { removed?: RemovedAnswer[]; otherTitles?: Record<string, string> } = {},
) =>
  requestsOf(
    { item: anItem({ id: 'A', fiche: genericExample(), requests, ...overrides }), otherTitles },
    removed,
  );

describe('What a fiche shows of the requests of its note', () => {
  test('an answered search: its question, who wrote it and when, its sentences', () => {
    expect(shown([aSearch()])).toEqual({
      web: {
        answer: {
          asked: QUESTION,
          answeredAt: AT,
          origin: "Recherché et écrit par l'IA le 26 décembre 2026",
          sentences: [
            {
              text: 'Trivio est gratuit.',
              lead: expect.stringMatching(/^Source\s: $/),
              pages: [expect.objectContaining({ text: 'trivio.example' })],
            },
          ],
        },
        standing: null,
      },
      compare: null,
    });
  });

  test('an answered comparison: a table for each fiche, under the title the copy holds now', () => {
    const { web, compare } = shown([aComparison([PARLOTTE, DICTO])]);

    expect(web).toBeNull();
    expect(compare).toEqual({
      answer: {
        asked: expect.stringMatching(/^«\sParlotte\s»$/),
        answeredAt: AT,
        origin: "Écrit par l'IA d'après tes fiches, le 26 décembre 2026",
        tables: [
          { id: 'P', title: 'Parlotte, dictée vocale', rows: PARLOTTE.rows },
          { id: 'D', title: 'Dicto', rows: DICTO.rows },
        ],
      },
      standing: null,
    });
  });

  test('a fiche the copy does not hold has no table, and without any there is no block', () => {
    const request = aComparison([PARLOTTE, DICTO]);

    const { compare } = shown([request], { otherTitles: { D: 'Dicto' } });
    expect(compare?.answer?.tables.map(({ title }) => title)).toEqual(['Dicto']);
    expect(shown([request], { otherTitles: {} }).compare).toBeNull();
  });

  test.each<[string, Partial<Item>]>([
    ['an item without fiche', { fiche: undefined }],
    ['an item without request', { requests: [] }],
  ])('%s shows nothing', (_what, overrides) => {
    expect(shown([aSearch(), aComparison([PARLOTTE])], overrides)).toEqual({
      web: null,
      compare: null,
    });
  });

  test('an item of an older server shows nothing', () => {
    const item = beforeRequests(anItem({ fiche: genericExample() }));

    expect(requestsOf({ item, otherTitles: {} }, [])).toEqual({ web: null, compare: null });
  });

  test('a date that cannot be read is left out, who wrote it is still said', () => {
    const answer = { ...aSearch().answer!, answered_at: '' };
    const compared = { ...aComparison([PARLOTTE]).answer!, answered_at: '' };
    const { web, compare } = shown([aSearch({ answer }), aComparison([], { answer: compared })]);

    expect(web?.answer?.origin).toBe("Recherché et écrit par l'IA");
    expect(compare?.answer?.origin).toBe("Écrit par l'IA d'après tes fiches");
  });
});

describe('A new request waits beside a former answer', () => {
  const NEW = 'Quelle est la licence de Trivio ?';

  test('each question has its own words', () => {
    const { web } = shown([aSearch({ state: 'waiting', state_at: AT, asked: NEW })]);

    expect(web?.answer?.asked).toBe(QUESTION);
    expect(web?.standing).toEqual({
      kind: 'web',
      state: 'waiting',
      stateAt: Date.parse(AT),
      asked: NEW,
      question: NEW,
    });
  });

  test('the same question asked again is not written twice', () => {
    const { web } = shown([aSearch({ state: 'waiting' })]);

    expect(web?.answer?.asked).toBe(QUESTION);
    expect(web?.standing).toMatchObject({ state: 'waiting', question: null });
  });

  test('once the note no longer asks, the answer stays alone', () => {
    const { web } = shown([aSearch({ state: 'nothing', asked: null })]);

    expect(web).toMatchObject({ answer: { asked: QUESTION }, standing: null });
  });

  test('a state of a newer server says nothing', () => {
    const state = 'later' as NoteRequest['state'];

    expect(shown([aSearch({ state, answer: null })]).web).toBeNull();
    expect(shown([aSearch({ state })]).web?.standing).toBeNull();
  });

  test('a kind of a newer server says nothing', () => {
    const kind = 'summary' as NoteRequest['kind'];

    expect(shown([aSearch({ kind })])).toEqual({ web: null, compare: null });
  });
});

describe('An answer removed leaves the fiche', () => {
  const removed: RemovedAnswer[] = [{ itemId: 'A', kind: 'web', answeredAt: AT }];

  test('alone, before any sync', () => {
    const { web, compare } = shown([aSearch(), aComparison([PARLOTTE])], { removed });

    expect(web).toBeNull();
    expect(compare?.answer?.tables).toHaveLength(1);
    expect(shown([aSearch()], { removed, id: 'B' }).web).not.toBeNull();
  });

  test('the request that waits beside it stays, with its question', () => {
    const asked = 'Quelle est la licence de Trivio ?';
    const { web } = shown([aSearch({ state: 'waiting', asked })], { removed });

    expect(web).toMatchObject({ answer: null, standing: { question: asked } });
  });

  // The server cancels it with the answer.
  test.each(['waiting', 'postponed', 'nothing'] as const)(
    'the request for the same words, %s, leaves with it',
    (state) => {
      expect(shown([aSearch({ state })], { removed }).web).toBeNull();
      expect(shown([aSearch({ state })]).web?.standing).toMatchObject({ state });
    },
  );

  // Asked again with other words (RG-158): it is another answer.
  test('a later answer is shown', () => {
    const later = '2026-12-27T09:00:00Z';
    const answer = anAnswer({ ...aSearch().answer!, answered_at: later });

    expect(shown([aSearch({ answer })], { removed }).web).toMatchObject({
      answer: { answeredAt: later },
    });
  });
});

describe('A private item says of no request that it leaves (RG-12)', () => {
  const states = (state: NoteRequest['state']) =>
    shown([aSearch({ state, answer: null })], { is_private: true }).web?.standing?.state ?? null;

  test.each(['waiting', 'postponed', 'not_sent'] as const)('%s is not shown', (state) => {
    expect(states(state)).toBeNull();
  });

  test.each(['nothing', 'no_fiche'] as const)('%s, found before, stays', (state) => {
    expect(states(state)).toBe(state);
  });

  test('an answer stays, without what was asked since', () => {
    const { web } = shown([aSearch({ state: 'waiting', asked: 'Et son prix ?' })], {
      is_private: true,
    });

    expect(web).toMatchObject({ answer: { asked: QUESTION }, standing: null });
  });
});

describe('A request without answer says where it stands', () => {
  const MINUTE = 60_000;
  const standing = (
    kind: NoteRequest['kind'],
    state: NoteRequest['state'],
    overrides: Partial<NoteRequest> = {},
  ) => {
    const request = { kind, state, state_at: AT, asked: 'Parlotte', answer: null, ...overrides };
    const found = shown([request])[kind]?.standing;
    if (found == null) {
      throw new Error('No standing');
    }
    return found;
  };
  const said = (minutes: number, ...given: Parameters<typeof standing>) =>
    standingText(standing(...given), Date.parse(AT) + minutes * MINUTE).replaceAll(/\s/g, ' ');

  test.each<[NoteRequest['kind'], NoteRequest['state'], string]>([
    ['web', 'waiting', "Hippo cherche. Réponse dans le quart d'heure."],
    ['web', 'postponed', 'Budget du mois atteint. Hippo cherchera le 1er janvier.'],
    ['web', 'nothing', 'Rien de sûr trouvé le 26 décembre 2026.'],
    [
      'web',
      'not_sent',
      "Cette demande n'a pas pu partir. Tu peux l'écrire autrement dans ta note.",
    ],
    ['compare', 'waiting', "Hippo compare. Réponse dans le quart d'heure."],
    ['compare', 'postponed', 'Budget du mois atteint. Hippo comparera le 1er janvier.'],
    ['compare', 'nothing', 'Rien de sûr trouvé le 26 décembre 2026.'],
    ['compare', 'no_fiche', 'Aucune de tes fiches publiques ne parle de « Parlotte ».'],
    [
      'compare',
      'not_sent',
      "Cette demande n'a pas pu partir. Tu peux l'écrire autrement dans ta note.",
    ],
  ])('%s, %s', (kind, state, expected) => {
    expect(said(5, kind, state)).toBe(expected);
  });

  test.each([
    [0, "Hippo cherche. Réponse dans le quart d'heure."],
    [30, "Hippo cherche. Réponse dans le quart d'heure."],
    [31, 'Hippo cherche. La réponse arrivera dès que possible.'],
    [3 * 24 * 60, 'Hippo cherche. La réponse arrivera dès que possible.'],
    // The clock of the iPhone is late.
    [-2, "Hippo cherche. Réponse dans le quart d'heure."],
  ])('after %d minutes', (minutes, expected) => {
    expect(said(minutes, 'web', 'waiting')).toBe(expected);
  });

  // The months are those of Paris, where the budget is counted.
  test.each<[string, string, string, string]>([
    [
      '5 days later',
      AT,
      '2026-12-31T22:59:00Z',
      'Budget du mois atteint. Hippo cherchera le 1er janvier.',
    ],
    [
      'once the month has come',
      AT,
      '2026-12-31T23:00:00Z',
      'Hippo cherche. La réponse arrivera dès que possible.',
    ],
    [
      'a year later',
      AT,
      '2027-12-26T09:00:00Z',
      'Hippo cherche. La réponse arrivera dès que possible.',
    ],
    [
      'minutes before the month',
      '2026-12-31T22:55:00Z',
      '2026-12-31T23:05:00Z',
      'Hippo cherche. La réponse arrivera dès que possible.',
    ],
    [
      'minutes after it began',
      '2026-12-31T23:30:00Z',
      '2026-12-31T23:35:00Z',
      'Budget du mois atteint. Hippo cherchera le 1er février.',
    ],
  ])('a postponed request promises a month to come only: %s', (_when, state_at, now, expected) => {
    const text = standingText(standing('web', 'postponed', { state_at }), Date.parse(now));

    expect(text.replaceAll(/\s/g, ' ')).toBe(expected);
  });

  test.each<[NoteRequest['state'], string]>([
    ['waiting', 'Hippo cherche. La réponse arrivera dès que possible.'],
    ['postponed', 'Budget du mois atteint.'],
    ['nothing', 'Rien de sûr trouvé.'],
  ])('%s, without a date that can be read', (state, expected) => {
    expect(said(5, 'web', state, { state_at: '' })).toBe(expected);
  });

  test('its words are above its state, unless the state says them', () => {
    expect(standing('web', 'waiting', { asked: QUESTION }).question).toBe(QUESTION);
    expect(standing('compare', 'waiting').question).toMatch(/^«\sParlotte\s»$/);
    expect(standing('compare', 'no_fiche').question).toBeNull();
  });
});

describe('VoiceOver reads a row of a comparison at once', () => {
  test.each([
    [
      { aspect: 'Prix', here: '12 € par mois', other: '' },
      'Prix. Ici : 12 € par mois. Dicto : ne le dit pas.',
    ],
    [
      { aspect: 'Licence', here: '', other: 'Libre depuis 2026.' },
      'Licence. Ici : ne le dit pas. Dicto : Libre depuis 2026.',
    ],
    [
      { aspect: 'Hors ligne ?', here: 'Oui !', other: 'Non' },
      'Hors ligne ? Ici : Oui ! Dicto : Non.',
    ],
  ])('%p', (row, expected) => {
    expect(comparedRowLabel(row, 'Dicto')).toBe(expected);
  });
});
