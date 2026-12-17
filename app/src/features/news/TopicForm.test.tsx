// The sheet of a topic (news-choices-screen): a proposal followed, a topic created or changed.
import { screen } from 'expo-router/testing-library';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { problem } from '@/testing/fakeNews';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  scrollCommands,
  setHeaderHeight,
  press,
  pressAlertButton,
  settle,
  swipeSheetDown,
  tabSets,
} from '@/testing/renderApp';

import {
  aChoices,
  aFeed,
  aGeneralFeed,
  aProposedFeed,
  aProposedTopic,
  aTopic,
} from './__fixtures__/builders';
import {
  announced,
  button,
  groupUnder,
  isOn,
  openNews,
  page,
  queryButton,
  row,
  tickOf,
  typeIn,
} from './__fixtures__/page';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const NAME = 'Nom';
const HIPPO_WORDS = 'Ce que Hippo cherchera';
const MY_WORDS = "Ce qui t'intéresse, avec tes mots";
const TO_THE_AI = "Ces mots partent à l'IA chaque matin : n'y mets rien de personnel.";

const sheet = () => screen.queryByTestId('news-topic-sheet');
const valueOf = (label: string): unknown => screen.getByLabelText(label).props.value;

const finance = () =>
  aChoices({
    topics: [aTopic(1, 'Java', [1], { key: 'java' })],
    feeds: [aFeed(1, 'Tenue'), aFeed(2, 'Arrêtée', { status: 'cut' }), aGeneralFeed(3, 'La Dune')],
    proposed: [
      aProposedTopic('java', 'Java'),
      aProposedTopic('finance', 'Bourse et investissement', [
        aProposedFeed('AMF', { note: 'Officiel' }),
        aProposedFeed('Le Revenu', {
          note: 'Vend aussi du conseil',
          ticked: false,
          articles_per_week: null,
        }),
        aProposedFeed('Autre'),
        aProposedFeed('Tenue', { feed_id: 1 }),
        aProposedFeed('Arrêtée', { feed_id: 2 }),
        aProposedFeed('La Dune', { feed_id: 3 }),
      ]),
    ],
  });

describe('A proposed topic is seen before it is followed', () => {
  test('A topic is followed with the sources chosen', async () => {
    const app = await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();
    expect(valueOf(NAME)).toBe('Bourse et investissement');
    expect(valueOf(HIPPO_WORDS)).toBe('Hippo cherche Bourse et investissement.');
    expect(screen.getByText('Officiel · 1 par jour')).toBeVisible();
    expect(screen.getByText('Vend aussi du conseil')).toBeVisible();
    expect(['AMF', 'Le Revenu', 'Autre', 'Tenue', 'Arrêtée'].map((n) => isOn(tickOf(n)))).toEqual([
      true,
      false,
      true,
      true,
      false,
    ]);
    // In the general news of the user, it serves no topic: the server would refuse it.
    expect(screen.queryByRole('checkbox', { name: /La Dune/ })).toBeNull();

    await press(tickOf('AMF'));
    await press(button('Suivre ce thème'));
    await settle();

    expect(app.news.sent()).toEqual([
      [
        'POST',
        '/api/news/topics',
        {
          key: 'finance',
          name: 'Bourse et investissement',
          text: 'Hippo cherche Bourse et investissement.',
          feed_ids: [1],
          catalogue_feeds: ['autre'],
        },
      ],
    ]);
    expect(sheet()).toBeNull();
    expect(groupUnder('Ce que tu suis')).toContain('Bourse et investissement');
    expect(page().queryByText('Proposés par Hippo')).toBeNull();
    expect(page().getByText('Bourse et investissement suivi')).toBeVisible();
    expect(announced()).toContain('Bourse et investissement suivi');
  });

  test('The topic of investing says what it never does', async () => {
    await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();

    expect(screen.getByText('Des faits et leurs sources, jamais un conseil.')).toBeVisible();
    expect(screen.getByText(TO_THE_AI)).toBeVisible();
  });

  test.each([
    ['« Annuler »', () => press(button('Annuler'))],
    ['pulling it down', swipeSheetDown],
  ])('Leaving with words changed asks first, by %s', async (_name, leave) => {
    const app = await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();
    await typeIn(HIPPO_WORDS, 'Mes mots');

    await leave();
    expect(alertsShown().at(-1)?.title).toBe('Abandonner tes changements ?');
    await pressAlertButton('Continuer');
    expect(valueOf(HIPPO_WORDS)).toBe('Mes mots');

    await leave();
    expect(alertsShown()).toHaveLength(2);
    await pressAlertButton('Abandonner');
    await settle();
    expect(sheet()).toBeNull();
    expect(app.news.sent()).toEqual([]);
  });

  test('leaving with a source unticked asks first too', async () => {
    await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();
    await press(tickOf('AMF'));

    await press(button('Annuler'));

    expect(alertsShown()).toHaveLength(1);
    expect(sheet()).not.toBeNull();
  });

  test('only the topic of investing speaks of advice', async () => {
    await openNews(aChoices({ proposed: [aProposedTopic('garden', 'Plantes et jardin')] }));
    await press(row('Plantes et jardin'));
    await settle();

    expect(screen.getByText(TO_THE_AI)).toBeVisible();
    expect(screen.queryByText(/jamais un conseil/)).toBeNull();
  });

  test('a later read changes nothing of the form', async () => {
    const app = await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();
    await typeIn(HIPPO_WORDS, 'Mes mots');
    await press(tickOf('AMF'));
    app.news.choices = { ...finance(), catalogue: { topics: [], general: [] } };
    app.news.answer(problem(409, 'news-limit', 'La veille suit 20 thèmes au plus.'));

    await press(button('Suivre ce thème'));
    await settle();

    expect(valueOf(HIPPO_WORDS)).toBe('Mes mots');
    expect(isOn(tickOf('AMF'))).toBe(false);
    expect(isOn(tickOf('Autre'))).toBe(true);
  });

  test('a name already taken brings the form back to it', async () => {
    const app = await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();
    await setHeaderHeight(60);
    scrollCommands();
    app.news.answer(problem(409, 'name-taken'));

    await press(button('Suivre ce thème'));
    await settle();

    expect(screen.getByText('Un autre thème porte déjà ce nom.')).toBeVisible();
    expect(scrollCommands()).toEqual([{ y: -60, animated: true }]);
  });

  test('once the NAS no longer answers, the form cannot be sent', async () => {
    const app = await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();
    app.news.networkOff = true;
    await press(button('Suivre ce thème'));
    await settle();
    app.news.networkOff = false;

    expect(button('Suivre ce thème')).toBeDisabled();
    await press(button('Suivre ce thème'));
    expect(app.news.sent()).toEqual([]);
  });

  test('nothing changed, it closes at once', async () => {
    const app = await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();

    await press(button('Annuler'));
    await settle();

    expect(sheet()).toBeNull();
    expect(alertsShown()).toEqual([]);
    expect(app.news.sent()).toEqual([]);
  });

  test('a proposal is followed as it is', async () => {
    const app = await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();

    await press(button('Suivre ce thème'));
    await settle();

    expect(app.news.sent()[0]?.[2]).toMatchObject({
      feed_ids: [1],
      catalogue_feeds: ['amf', 'autre'],
    });
    expect(sheet()).toBeNull();
    expect(app.pathname()).toBe('/news');
  });

  test('a proposal followed on the other iPhone says so, and keeps the words', async () => {
    const app = await openNews(finance());
    await press(row('Bourse et investissement'));
    await settle();
    app.news.answer(problem(409, 'already-followed', 'Ce thème est déjà dans la veille.'));

    await press(button('Suivre ce thème'));
    await settle();

    expect(alertsShown().at(-1)?.message).toBe('Ce thème est déjà dans la veille.');
    expect(sheet()).not.toBeNull();
    expect(valueOf(HIPPO_WORDS)).toBe('Hippo cherche Bourse et investissement.');
  });
});

describe('The user creates a topic and changes its words', () => {
  const one = () => aChoices({ topics: [aTopic(1, 'Java', [1])], feeds: [aFeed(1, 'Zinc')] });

  test('A topic is created, then given sources', async () => {
    const app = await openNews(one());
    await press(row('Créer un thème'));
    await settle();
    expect(button('Créer')).toBeDisabled();
    expect(screen.getByText(TO_THE_AI)).toBeVisible();

    await typeIn(NAME, ' Vélo à  Lille ');
    expect(button('Créer')).toBeDisabled();
    await typeIn(MY_WORDS, 'Nouvelles pistes,\ntravaux.');
    await press(button('Créer'));
    await settle();

    expect(app.news.sent()).toEqual([
      [
        'POST',
        '/api/news/topics',
        {
          name: 'Vélo à Lille',
          text: 'Nouvelles pistes, travaux.',
          feed_ids: [],
          catalogue_feeds: [],
        },
      ],
    ]);
    expect(sheet()).toBeNull();
    expect(tabSets()).toBe(1);
    expect(page().getByRole('header', { name: 'Vélo à Lille' })).toBeVisible();
    expect(page().getByText(/cherché par l'IA dans toutes tes autres sources/)).toBeVisible();
    expect(row('Ajouter une source')).toBeEnabled();
  });

  test('A name already taken is said under the name', async () => {
    const app = await openNews(one());
    await press(row('Créer un thème'));
    await settle();
    await typeIn(NAME, 'java');
    await typeIn(MY_WORDS, 'Mes mots');
    app.news.answer(problem(409, 'name-taken'));

    await press(button('Créer'));
    await settle();

    expect(screen.getByText('Un autre thème porte déjà ce nom.')).toBeVisible();
    expect(alertsShown()).toEqual([]);
    expect(valueOf(MY_WORDS)).toBe('Mes mots');

    await typeIn(NAME, 'Java 25');
    expect(screen.queryByText('Un autre thème porte déjà ce nom.')).toBeNull();
    expect(button('Créer')).toBeEnabled();
  });

  test('the words of a topic are changed, and only what changed is sent', async () => {
    const app = await openNews(one(), { url: '/news/topic/1' });
    await press(button(/^Les mots de Java\./));
    await settle();
    expect(valueOf(NAME)).toBe('Java');
    expect(button('Enregistrer')).toBeDisabled();

    await typeIn(MY_WORDS, 'La machine virtuelle');
    await press(button('Enregistrer'));
    await settle();

    expect(app.news.sent()).toEqual([
      ['PATCH', '/api/news/topics/1', { text: 'La machine virtuelle' }],
    ]);
    expect(sheet()).toBeNull();
    expect(page().getByText('La machine virtuelle')).toBeVisible();
  });

  test('too long a name or words cannot be sent, and say why', async () => {
    await openNews(one());
    await press(row('Créer un thème'));
    await settle();
    await typeIn(NAME, 'é'.repeat(41));
    await typeIn(MY_WORDS, 'a'.repeat(501));

    expect(screen.getByText('40 caractères au plus. Il y en a 41.')).toBeVisible();
    expect(screen.getByText('500 caractères au plus. Il y en a 501.')).toBeVisible();
    expect(button('Créer')).toBeDisabled();
  });

  test('a lost answer keeps what was written, and one press sends it once', async () => {
    const app = await openNews(one());
    await press(row('Créer un thème'));
    await settle();
    await typeIn(NAME, 'Vélo');
    await typeIn(MY_WORDS, 'Mes mots');
    const held = app.news.hold();
    app.news.answer(held.answer);

    await press(button('Créer'));
    await swipeSheetDown();
    expect(sheet()).not.toBeNull();
    expect(queryButton('Créer')).toBeNull();
    held.release(writeAnswers.noAnswer());
    await settle();

    expect(app.news.sent()).toHaveLength(1);
    expect(alertsShown().map(({ title }) => title)).toEqual(['Pas de réponse du NAS']);
    expect(alertsShown()[0]?.message).toMatch(/a peut-être été créé/);
    expect(valueOf(MY_WORDS)).toBe('Mes mots');
  });

  test('a topic that is gone, and a proposal that is none, say so', async () => {
    await openNews(one(), { url: '/news-topic?id=9' });
    expect(screen.getByText("Ce thème n'existe plus.")).toBeVisible();
    await tearDown();

    await openNews(one(), { url: '/news-topic?key=later' });
    expect(screen.getByText("Ce thème n'est plus proposé.")).toBeVisible();
  });
});
