// Which article of an event is proposed, and what the event says once one is kept (news-keep
// design D5, D6): pure, every row of the table of D6.
import { anEditionStory } from '@/features/offline/__fixtures__/builders';
import type { KeptItem, KeptPage } from '@/features/offline/kept';

import { lineText, keepableArticles, keptOf, keptView, proposedArticle } from './keep';
import type { EditionArticle, EditionStory } from './stories';

/** An article of `media`; `refuses` undefined: the server does not tell. */
const article = (media: string, refuses: boolean | undefined, url = `https://${media}.test/a`) =>
  ({ media, title: `Titre de ${media}`, url, link_only: refuses }) as EditionArticle;

const aStory = (articles: EditionArticle[], ...sources: number[][]): EditionStory =>
  anEditionStory({
    articles,
    sentences: sources.map((cited) => ({ text: 'Phrase.', kind: 'fact', sources: cited })),
  });

const proposed = (story: EditionStory) => proposedArticle(story)?.name;

describe('The article proposed', () => {
  const [octet, dune, cap] = [
    article('Octet', false),
    article('La Dune', false),
    article('Cap', true),
  ];

  test('is the one the most sentences name, a source named twice in one counting once', () => {
    expect(proposed(aStory([octet, dune], [1, 1, 1], [2], [2]))).toBe('La Dune');
  });

  test('between equals, is the first of the event', () => {
    expect(proposed(aStory([octet, dune], [2], [1]))).toBe('Octet');
  });

  test('without a sentence, is the first that accepts the AI', () => {
    expect(proposed(aStory([cap, dune, octet]))).toBe('La Dune');
  });

  test('never refuses the AI while another accepts it, however cited', () => {
    expect(proposed(aStory([cap, octet], [1], [1]))).toBe('Octet');
  });

  test('all refusing, is the first of the event, however cited', () => {
    expect(proposed(aStory([cap, article('La Vigie', true)], [2], [2]))).toBe('Cap');
  });

  test('is none when the server does not tell who refuses', () => {
    const story = aStory([article('Octet', undefined), article('La Dune', undefined)], [1]);
    expect(proposedArticle(story)).toBeNull();
    expect(keepableArticles(story)).toEqual([]);
  });

  test('is never a link that is not a web one', () => {
    const story = aStory([article('Octet', false, 'tel:15'), dune], [1], [1]);
    expect(keepableArticles(story).map(({ name }) => name)).toEqual(['La Dune']);
    expect(proposed(story)).toBe('La Dune');
  });

  test('keeps the name it has in the event', () => {
    const second = article('Octet', false, 'https://octet.test/b');
    expect(proposed(aStory([octet, second], [2]))).toBe('Octet (2)');
  });
});

const waitingItem: KeptItem = {
  itemId: 'I1',
  fromEdition: true,
  linkOnly: false,
  hasFiche: false,
  failed: false,
  submitted: false,
  isPrivate: false,
  undoable: true,
};
const item = (overrides: Partial<KeptItem> = {}): KeptItem => ({ ...waitingItem, ...overrides });
type Capture = NonNullable<KeptPage['capture']>;
const capture = (state: Capture['state'], attempted = false): Capture => ({
  clientId: 'C1',
  state,
  attempted,
});

/** What an event of one article says, once its page is this. */
function said(
  page: Omit<KeptPage, 'url'>,
  { offline = false, refuses = false }: { offline?: boolean; refuses?: boolean } = {},
) {
  const octet = article('Octet', refuses);
  const kept = keptOf(aStory([octet]), new Map([[octet.url, { ...page, url: octet.url }]]));
  if (kept === null) {
    return null;
  }
  const { title, detail, itemId, canUndo } = keptView(kept, { offline });
  return [lineText(kept), title, detail, itemId !== null && 'Ouvrir', canUndo && 'Annuler'];
}

const NIGHT = 'Octet · fiche la nuit prochaine';
const HERE = 'Sur cet iPhone. Partira au retour du réseau.';
const NOT_SENT = 'Sur cet iPhone, pas encore envoyée.';
const LINK = 'Octet, sans fiche';

describe('What an event says of its keeping', () => {
  test('nothing known: nothing said', () => {
    expect(keptOf(aStory([article('Octet', false)]), new Map())).toBeNull();
  });

  test.each<[string, Parameters<typeof said>, unknown[]]>([
    [
      'in the queue, offline',
      [{ item: null, capture: capture('waiting') }, { offline: true }],
      ['Gardée', 'Gardée', HERE, false, 'Annuler'],
    ],
    [
      'in the queue, online',
      [{ item: null, capture: capture('waiting') }],
      ['Gardée', 'Gardée', NIGHT, false, 'Annuler'],
    ],
    [
      'in the queue, online, its sending left without a useful answer',
      [{ item: null, capture: capture('waiting', true) }],
      ['Gardée', 'Gardée', NOT_SENT, false, 'Annuler'],
    ],
    [
      'being sent',
      [{ item: null, capture: capture('sending') }],
      ['Gardée', 'Gardée', NIGHT, false, false],
    ],
    [
      'accepted',
      [{ item: null, capture: capture('accepted') }],
      ['Gardée', 'Gardée', NIGHT, false, false],
    ],
    [
      'accepted, offline',
      [{ item: null, capture: capture('accepted', true) }, { offline: true }],
      ['Gardée', 'Gardée', NIGHT, false, false],
    ],
    [
      'in the batch of the night',
      [{ item: item({ submitted: true, undoable: false }), capture: null }],
      ['Gardée', 'Gardée', 'Octet · analyse en cours cette nuit', 'Ouvrir', false],
    ],
    [
      'in the queue, its medium refusing the AI',
      [{ item: null, capture: capture('accepted') }, { refuses: true }],
      ['Gardée', 'Gardée', LINK, false, false],
    ],
    [
      'an item that waits',
      [{ item: item(), capture: null }],
      ['Gardée', 'Gardée', NIGHT, 'Ouvrir', 'Annuler'],
    ],
    [
      'an item that waits, offline',
      [{ item: item(), capture: null }, { offline: true }],
      ['Gardée', 'Gardée', NIGHT, 'Ouvrir', false],
    ],
    [
      'an item that waits, something to lose',
      [{ item: item({ undoable: false }), capture: null }],
      ['Gardée', 'Gardée', NIGHT, 'Ouvrir', false],
    ],
    [
      'an item not read yet, its medium refusing the AI that morning',
      [{ item: item(), capture: null }, { refuses: true }],
      ['Gardée', 'Gardée', LINK, 'Ouvrir', 'Annuler'],
    ],
    [
      'a link-only item, private too',
      [{ item: item({ linkOnly: true, isPrivate: true, undoable: false }), capture: null }],
      ['Gardée', 'Gardée', LINK, 'Ouvrir', false],
    ],
    [
      'an item with a fiche, whose new analysis failed',
      [{ item: item({ hasFiche: true, failed: true, undoable: false }), capture: null }],
      ['Gardée', 'Gardée', 'Sa fiche est prête.', 'Ouvrir', false],
    ],
    [
      'an item failed without a fiche',
      [{ item: item({ failed: true }), capture: null }],
      ['Gardée', 'Gardée', 'Analyse en échec', 'Ouvrir', 'Annuler'],
    ],
    [
      'a private item without a fiche',
      [{ item: item({ isPrivate: true, undoable: false }), capture: null }],
      ['Gardée', 'Gardée', 'Privé, sans fiche', 'Ouvrir', false],
    ],
    [
      'an item of another source',
      [{ item: item({ fromEdition: false, undoable: false }), capture: null }],
      ['Déjà dans ta bibliothèque', 'Déjà dans ta bibliothèque', null, 'Ouvrir', false],
    ],
    [
      'an item and its capture, whose answer was lost',
      [{ item: item(), capture: capture('waiting') }],
      ['Gardée', 'Gardée', NIGHT, 'Ouvrir', 'Annuler'],
    ],
    [
      'an item whose capture is being sent again',
      [{ item: item(), capture: capture('sending') }],
      ['Gardée', 'Gardée', NIGHT, 'Ouvrir', false],
    ],
  ])('%s', (_name, args, expected) => {
    expect(said(...args)).toEqual(expected);
  });

  test('of several pages: kept from an edition, then waiting on this iPhone, then any other', () => {
    const articles = ['Octet', 'La Dune', 'Cap'].map((media) => article(media, false));
    const other = { item: item({ fromEdition: false }), capture: null };
    const waiting = { item: null, capture: capture('waiting') };
    const own = { item: item(), capture: null };
    const told = (...pages: (Omit<KeptPage, 'url'> | null)[]) =>
      keptOf(
        aStory(articles),
        new Map(
          pages.flatMap((page, i) => {
            const url = articles[i]?.url ?? '';
            return page === null ? [] : [[url, { ...page, url }] as const];
          }),
        ),
      )?.named.name;

    expect(told(other, waiting, own)).toBe('Cap');
    expect(told(other, waiting)).toBe('La Dune');
    expect(told(null, other, other)).toBe('La Dune');
  });
});
