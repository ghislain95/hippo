import {
  aChoices,
  aFeed,
  aGeneralFeed,
  aProposedFeed,
  aProposedTopic,
  aTopic,
  failing,
  fiveTopics,
  silent,
  sixteenTopics,
} from './__fixtures__/builders';
import {
  canServe,
  followForm,
  generalGroups,
  keepFeed,
  linkFeed,
  proposedTopics,
  sourceGroups,
  stopTopic,
  topicRows,
  topicsUsing,
  addTopic,
  type NewsChoices,
  type SourceRow,
} from './choices';

const names = (list: { name: string }[]) => list.map(({ name }) => name);
const shape = (rows: SourceRow[]) => rows.map(({ key, name, on }) => [key, name, on]);

describe('proposedTopics', () => {
  test('a proposal followed, even renamed, is no longer one', () => {
    const topics = [...fiveTopics(), aTopic(6, 'Mes actions', [], { key: 'finance' })];
    const proposed = proposedTopics(aChoices({ topics, proposed: sixteenTopics() }));

    expect(proposed).toHaveLength(10);
    expect(names(proposed)).not.toContain('Bourse et investissement');
  });
});

describe('topicRows', () => {
  const docker = aFeed(1, 'Docker');
  const zinc = aFeed(2, 'Zinc');
  const choices = aChoices({
    topics: [aTopic(5, 'Infra', [2, 1], { key: 'infra' })],
    feeds: [docker, zinc, aFeed(3, 'Ailleurs'), aGeneralFeed(4, 'La Dune')],
    proposed: [
      aProposedTopic('infra', 'Infra', [
        aProposedFeed('Docker', { feed_id: 1, note: 'Officiel' }),
        aProposedFeed('Nouvelle'),
        aProposedFeed('Dune', { feed_id: 4 }),
      ]),
    ],
  });
  const topic = choices.topics[0]!;

  test('its sources by name, then those proposed for it, never one of the general news', () => {
    expect(shape(topicRows(choices, topic, []))).toEqual([
      ['docker', 'Docker', true],
      ['#2', 'Zinc', true],
      ['nouvelle', 'Nouvelle', false],
    ]);
  });

  test('the note of the catalogue goes with the source the user has', () => {
    const [first] = topicRows(choices, topic, []);
    expect(first).toMatchObject({ note: 'Officiel', feed: docker });
  });

  test('a source untied keeps its place while it is shown, then leaves', () => {
    const shown = topicRows(choices, topic, []).map(({ key }) => key);
    const untied = linkFeed(choices, { topicId: 5, feedId: 2, linked: false });

    expect(shape(topicRows(untied, untied.topics[0]!, shown))).toEqual([
      ['docker', 'Docker', true],
      ['#2', 'Zinc', false],
      ['nouvelle', 'Nouvelle', false],
    ]);
    expect(shape(topicRows(untied, untied.topics[0]!, [])).map(([key]) => key)).toEqual([
      'docker',
      'nouvelle',
    ]);
  });

  test('a proposed source keeps its place once the user has it', () => {
    const shown = topicRows(choices, topic, []).map(({ key }) => key);
    const added = keepFeed(choices, {
      feed: aFeed(9, 'Nouvelle'),
      topicIds: [5],
      catalogueKey: 'nouvelle',
    });

    expect(shape(topicRows(added, added.topics[0]!, shown))).toEqual([
      ['docker', 'Docker', true],
      ['#2', 'Zinc', true],
      ['nouvelle', 'Nouvelle', true],
    ]);
  });

  test('a source cut is off, though it is tied', () => {
    const cut = { ...choices, feeds: [{ ...docker, status: 'cut' as const }, zinc] };
    expect(topicRows(cut, topic, [])[0]).toMatchObject({ on: false });
  });
});

describe('sourceGroups', () => {
  test('each source is in one group only, by name', () => {
    const choices = aChoices({
      topics: [aTopic(1, 'Java', [1, 2, 3, 6])],
      feeds: [
        aFeed(1, 'Zinc'),
        aFeed(2, 'Écume', silent(99)),
        aFeed(3, 'Panne', failing(3)),
        aFeed(4, 'Seule', { status: 'unused' }),
        aFeed(5, 'Coupée', { status: 'cut' }),
        aFeed(6, 'Récente', { failing_since: '2026-12-17T07:00:00Z' }),
        aGeneralFeed(7, 'La Dune'),
        aGeneralFeed(8, 'Le Cap', failing(2)),
        aGeneralFeed(9, 'Arrêtée', { status: 'cut' }),
      ],
    });
    const groups = sourceGroups(choices);

    expect(names(groups.failing)).toEqual(['Le Cap', 'Panne']);
    expect(names(groups.general)).toEqual(['La Dune', 'Le Cap']);
    expect(names(groups.used)).toEqual(['Écume', 'Récente', 'Zinc']);
    expect(names(groups.unused)).toEqual(['Seule']);
    expect(names(groups.cut)).toEqual(['Arrêtée', 'Coupée']);
  });
});

describe('generalGroups', () => {
  const choices = aChoices({
    feeds: [
      aGeneralFeed(1, 'La Dune'),
      aGeneralFeed(2, 'The Cape', { language: 'en' }),
      aGeneralFeed(3, 'Sans langue', { language: null }),
      aGeneralFeed(4, 'Das Kap', { language: 'de' }),
      aGeneralFeed(5, 'Refus', { link_only: true }),
      aFeed(6, 'Thème'),
    ],
    general: [aProposedFeed('La Dune', { feed_id: 1 }), aProposedFeed('Le Phare')],
  });

  test('by language, the link-only ones apart, then those proposed', () => {
    const groups = generalGroups(choices, []);
    expect(names(groups.french)).toEqual(['La Dune']);
    expect(names(groups.english)).toEqual(['The Cape']);
    expect(names(groups.others)).toEqual(['Das Kap', 'Sans langue']);
    expect(names(groups.linkOnly)).toEqual(['Refus']);
    expect(groups.proposed.map(({ key, on }) => [key, on])).toEqual([['le-phare', false]]);
  });

  test('a proposed source added stays in its place while it is shown', () => {
    const added = keepFeed(choices, {
      feed: aGeneralFeed(9, 'Le Phare'),
      topicIds: [],
      catalogueKey: 'le-phare',
    });
    const groups = generalGroups(added, ['le-phare']);
    expect(names(groups.french)).toEqual(['La Dune']);
    expect(groups.proposed.map(({ key, on }) => [key, on])).toEqual([['le-phare', true]]);
    expect(names(generalGroups(added, []).french)).toEqual(['La Dune', 'Le Phare']);
  });
});

describe('followForm', () => {
  const proposal = aProposedTopic('finance', 'Bourse et investissement', [
    aProposedFeed('AMF'),
    aProposedFeed('Le Revenu', { ticked: false }),
    aProposedFeed('Tenue', { feed_id: 1 }),
    aProposedFeed('Coupée', { feed_id: 2 }),
    aProposedFeed('Générale', { feed_id: 3 }),
  ]);
  const choices = aChoices({
    feeds: [
      aFeed(1, 'Tenue'),
      aFeed(2, 'Coupée', { status: 'cut' }),
      aGeneralFeed(3, 'Générale', {}),
    ],
    proposed: [proposal],
  });

  test('ticked as the catalogue says, but for those the user cut; a general one is not there', () => {
    const { feeds, ticked } = followForm(choices, proposal);
    expect(names(feeds)).toEqual(['AMF', 'Le Revenu', 'Tenue', 'Coupée']);
    expect(ticked).toEqual(['amf', 'tenue']);
  });
});

describe('canServe', () => {
  const choices = aChoices({
    topics: [aTopic(1, 'Entreprises', [], { key: 'companies' }), aTopic(2, 'À moi')],
    feeds: [aFeed(1, 'Refus', { link_only: true }), aFeed(2, 'Libre'), aGeneralFeed(3, 'La Dune')],
    proposed: [
      aProposedTopic('companies', 'Entreprises', [aProposedFeed('Refus', { feed_id: 1 })]),
    ],
  });
  const [own, mine] = choices.topics as [NewsChoices['topics'][0], NewsChoices['topics'][0]];
  const [refusing, free, general] = choices.feeds as NewsChoices['feeds'];

  test('a link-only source serves the topic it is proposed for only, a general one none', () => {
    expect(canServe(choices, refusing!, own)).toBe(true);
    expect(canServe(choices, refusing!, mine)).toBe(false);
    expect(canServe(choices, free!, mine)).toBe(true);
    expect(canServe(choices, general!, mine)).toBe(false);
  });
});

describe('what a change answered does to the choices shown, until they are read again', () => {
  const choices = aChoices({
    topics: [aTopic(1, 'Java', [1, 2]), aTopic(2, 'IA', [2])],
    feeds: [aFeed(1, 'Zinc'), aFeed(2, 'Cuivre'), aFeed(3, 'Étain', { status: 'cut' })],
  });
  const statuses = ({ feeds }: NewsChoices) => feeds.map(({ status }) => status);

  test('a source no topic uses any more is unused, and read again once tied', () => {
    const untied = linkFeed(choices, { topicId: 1, feedId: 1, linked: false });
    expect(statuses(untied)).toEqual(['unused', 'read', 'cut']);
    expect(statuses(linkFeed(untied, { topicId: 2, feedId: 1, linked: true }))).toEqual([
      'read',
      'read',
      'cut',
    ]);
  });

  test('a source cut that is tied is read again', () => {
    const tied = linkFeed(choices, { topicId: 1, feedId: 3, linked: true });
    expect(statuses(tied)).toEqual(['read', 'read', 'read']);
    expect(topicsUsing(tied, 3).map(({ name }) => name)).toEqual(['Java']);
  });

  test('a topic stopped lets its sources go', () => {
    const stopped = stopTopic(choices, 1);
    expect(stopped.topics.map(({ id }) => id)).toEqual([2]);
    expect(statuses(stopped)).toEqual(['unused', 'read', 'cut']);
  });

  test('a topic is added, then replaced in its place', () => {
    const added = addTopic(choices, aTopic(3, 'Vélo', [3]), { follows: true });
    expect(names(added.topics)).toEqual(['Java', 'IA', 'Vélo']);
    expect(statuses(added)).toEqual(['read', 'read', 'read']);
    const renamed = addTopic(added, aTopic(1, 'Java 25', [1, 2]), { follows: false });
    expect(names(renamed.topics)).toEqual(['Java 25', 'IA', 'Vélo']);
  });
});
