// The page of a topic and the one of the general news (news-choices-screen).
import { fireEvent } from 'expo-router/testing-library';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  alertsShown,
  goBack,
  press,
  pressAlertButton,
  pressTab,
  settle,
  shownTab,
  styleOf,
  type App,
} from '@/testing/renderApp';

import {
  aChoices,
  aFeed,
  aGeneralFeed,
  aProposedFeed,
  aProposedTopic,
  aTopic,
  failing,
} from './__fixtures__/builders';
import {
  groupUnder,
  isOn,
  openNews,
  page,
  pageTexts,
  pressSources,
  queryRow,
  row,
  setFontScale,
  switchOf,
} from './__fixtures__/page';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const infra = (feedIds: number[]) => aTopic(5, 'Infra et DevOps', feedIds, { key: 'infra' });

describe('The page of a topic ties and unties its sources', () => {
  test('A source untied stays in view', async () => {
    const app = await openNews(
      aChoices({
        topics: [infra([1, 2])],
        feeds: [aFeed(1, 'Cuivre'), aFeed(2, 'Zinc', { retained: 0 })],
      }),
    );
    await press(row('Infra et DevOps'));
    await settle();
    expect(page().getByText('1 par jour · 2 retenus en 30 jours')).toBeVisible();

    await press(switchOf('Cuivre'));
    await settle();

    expect(app.news.sent()).toEqual([['DELETE', '/api/news/topics/5/feeds/1', null]]);
    expect(groupUnder('Ses sources').slice(0, 4)).toEqual([
      'Cuivre',
      "Plus lue : aucun thème ne l'utilise",
      'Zinc',
      '1 par jour · aucun retenu en 30 jours',
    ]);
    expect(isOn(switchOf('Cuivre'))).toBe(false);
    expect(isOn(switchOf('Zinc'))).toBe(true);

    // Left, then opened again: only its sources.
    await goBack();
    await press(row('Infra et DevOps'));
    await settle();
    expect(queryRow('Cuivre')).toBeNull();
    expect(switchOf('Zinc')).toBeVisible();
  });

  test('A source proposed is added by its switch', async () => {
    const app = await openNews(
      aChoices({
        topics: [infra([1])],
        feeds: [aFeed(1, 'Zinc')],
        proposed: [
          aProposedTopic('infra', 'Infra et DevOps', [
            aProposedFeed('Cuivre', { note: 'Officiel', language: 'en', articles_per_week: 21 }),
          ]),
        ],
      }),
      { url: '/news/topic/5' },
    );
    expect(page().getByText('Officiel · 3 par jour')).toBeVisible();
    expect(isOn(switchOf('Cuivre'))).toBe(false);

    await press(switchOf('Cuivre'));
    await settle();

    expect(app.news.sent()).toEqual([
      ['POST', '/api/news/feeds', { catalogue_feed: 'cuivre', section: 'tech', topic_ids: [5] }],
    ]);
    expect(isOn(switchOf('Cuivre'))).toBe(true);
    expect(page().getByText('Lue dans les 15 minutes')).toBeVisible();
  });

  test('a source the user has is tied, not added', async () => {
    const app = await openNews(
      aChoices({
        topics: [infra([])],
        feeds: [aFeed(3, 'Zinc', { status: 'cut' })],
        proposed: [
          aProposedTopic('infra', 'Infra et DevOps', [aProposedFeed('Zinc', { feed_id: 3 })]),
        ],
      }),
      { url: '/news/topic/5' },
    );
    expect(page().getByText(/^Coupée/)).toBeVisible();

    await press(switchOf('Zinc'));
    await settle();

    expect(app.news.sent()).toEqual([['PUT', '/api/news/topics/5/feeds/3', null]]);
    expect(isOn(switchOf('Zinc'))).toBe(true);
    expect(page().queryByText(/^Coupée/)).toBeNull();
  });

  test('A topic is stopped after a confirmation', async () => {
    const app = await openNews(
      aChoices({
        topics: [infra([1])],
        feeds: [aFeed(1, 'Zinc')],
        proposed: [aProposedTopic('infra', 'Infra et DevOps')],
      }),
    );
    await press(row('Infra et DevOps'));
    await settle();

    await press(row('Ne plus suivre ce thème'));
    expect(alertsShown().at(-1)?.title.replaceAll('\u00a0', ' ')).toBe(
      'Ne plus suivre « Infra et DevOps » ?',
    );
    expect(alertsShown().at(-1)?.message).toMatch(/Tes sources restent/);
    await pressAlertButton('Annuler');
    expect(app.news.sent()).toEqual([]);

    await press(row('Ne plus suivre ce thème'));
    await pressAlertButton('Ne plus suivre');
    await settle();

    expect(app.news.sent()).toEqual([['DELETE', '/api/news/topics/5', null]]);
    expect(app.pathname()).toBe('/news');
    expect(groupUnder('Proposés par Hippo')).toContain('Infra et DevOps');
    expect(groupUnder('Ce que tu suis')).not.toContain('Infra et DevOps');
  });

  test('a topic opened by a link leads to the page once stopped', async () => {
    const app = await openNews(aChoices({ topics: [infra([])] }), { url: '/news/topic/5' });

    await press(row('Ne plus suivre ce thème'));
    await pressAlertButton('Ne plus suivre');
    await settle();

    expect(app.pathname()).toBe('/news');
  });

  test('a topic stopped while another tab is shown leaves that tab in place, then is gone', async () => {
    const app = await openNews(aChoices({ topics: [infra([1])], feeds: [aFeed(1, 'Zinc')] }));
    await press(row('Infra et DevOps'));
    await settle();
    const held = app.news.hold();
    app.news.answer(held.answer);
    await press(row('Ne plus suivre ce thème'));
    await pressAlertButton('Ne plus suivre');

    await pressTab('library');
    app.news.choices = aChoices({ feeds: [aFeed(1, 'Zinc', { status: 'unused' })] });
    held.release(writeAnswers.noContent());
    await settle();
    expect(shownTab()).toBe('library');
    await pressTab('today');
    await settle();

    expect(page().getByText("Ce thème n'existe plus.")).toBeVisible();
    expect(page().queryByRole('switch')).toBeNull();
  });

  test('a topic is not stopped while another change waits, and nothing is asked', async () => {
    const app = await openNews(aChoices({ topics: [infra([1])], feeds: [aFeed(1, 'Zinc')] }), {
      url: '/news/topic/5',
    });
    app.news.answer(writeAnswers.never());
    await press(switchOf('Zinc'));

    await press(row('Ne plus suivre ce thème'));

    expect(alertsShown()).toEqual([]);
    expect(page().getByText('Un changement était déjà en cours. Refais ce geste.')).toBeVisible();
  });

  test('untying the only source moves no row', async () => {
    await openNews(aChoices({ topics: [infra([1])], feeds: [aFeed(1, 'Zinc')] }), {
      url: '/news/topic/5',
    });
    expect(groupUnder('Ses sources')[0]).toBe('Zinc');

    await press(switchOf('Zinc'));
    await settle();

    expect(groupUnder('Ses sources')[0]).toBe('Zinc');
    expect(page().getByText(/cherché par l'IA dans toutes tes autres sources/)).toBeVisible();
  });

  test('a row keeps its height when its switch changes what it says', async () => {
    await openNews(aChoices({ topics: [infra([1])], feeds: [aFeed(1, 'Zinc')] }), {
      url: '/news/topic/5',
    });
    const texts = () => page().getByTestId('news-row-texts');
    await fireEvent(texts(), 'layout', { nativeEvent: { layout: { height: 58 } } });

    await press(switchOf('Zinc'));
    await settle();
    expect(page().getByText("Plus lue : aucun thème ne l'utilise")).toBeVisible();
    expect(styleOf(texts()).minHeight).toBe(58);

    // Another text size gives it another height.
    await setFontScale(1.2);
    expect(styleOf(texts()).minHeight).toBe(0);
    await setFontScale(1);
  });

  test('a source of the catalogue without answer is given up after fifteen seconds', async () => {
    const app = await openNews(
      aChoices({
        topics: [infra([])],
        proposed: [aProposedTopic('infra', 'Infra et DevOps', [aProposedFeed('Cuivre')])],
      }),
      { url: '/news/topic/5' },
    );
    app.news.answer(writeAnswers.never());

    await press(switchOf('Cuivre'));
    await settle(15_000);

    // Its site is not asked: the server answers at once, or not at all.
    expect(isOn(switchOf('Cuivre'))).toBe(false);
  });

  test('a topic stopped on the other iPhone says so', async () => {
    const app = await openNews(aChoices({ topics: [infra([1])], feeds: [aFeed(1, 'Zinc')] }), {
      url: '/news/topic/5',
    });
    app.news.choices = aChoices({ feeds: [aFeed(1, 'Zinc', { status: 'unused' })] });
    app.news.answer(writeAnswers.problem(404));

    await press(switchOf('Zinc'));
    await settle();

    expect(alertsShown().at(-1)?.title).toBe("Ce thème ou cette source n'existe plus.");
    expect(page().getByText("Ce thème n'existe plus.")).toBeVisible();
  });
});

describe('The sources of the general news are chosen too', () => {
  const general = () =>
    aChoices({
      feeds: [
        aGeneralFeed(1, 'La Dune'),
        aGeneralFeed(2, 'The Cape', { language: 'en', ...failing(3) }),
        aGeneralFeed(3, 'Sans Langue', { language: null }),
        aGeneralFeed(4, 'Le Refus', { link_only: true }),
        aGeneralFeed(5, 'Autre Refus', { link_only: true, language: 'en' }),
        aFeed(6, 'Zinc'),
      ],
      general: [aProposedFeed('Le Phare')],
    });

  async function openGeneral(): Promise<App> {
    const app = await openNews(general());
    await press(row('Actualité générale'));
    await settle();
    return app;
  }

  test('The sources that refuse the AI are apart', async () => {
    const app = await openGeneral();

    expect(groupUnder('En français')).toEqual(['La Dune', '1 par jour · 2 retenus en 30 jours']);
    expect(groupUnder('En anglais')).toEqual(['The Cape', 'Ne répond plus depuis 3 jours']);
    // Its group says its language; VoiceOver reads it with the source.
    expect(row('The Cape').props.accessibilityLabel).toMatch(/^The Cape, en anglais,/);
    expect(groupUnder('Autres langues')).toContain('Sans Langue');
    expect(groupUnder('Titres et liens seulement')).toEqual(
      expect.arrayContaining([
        'Autre Refus',
        'Le Refus',
        expect.stringMatching(/^Ces médias refusent que l'IA les lise/),
      ]),
    );
    expect(pageTexts()).not.toContain('Zinc');

    await press(switchOf('Le Refus'));
    await settle();

    expect(app.news.sent()).toEqual([['PATCH', '/api/news/feeds/4', { active: false }]]);
    expect(isOn(switchOf('Le Refus'))).toBe(false);
    expect(groupUnder('Titres et liens seulement')).toContain('Coupée');
  });

  test('one that Hippo proposes is added, and stays in its place', async () => {
    const app = await openGeneral();

    await press(switchOf('Le Phare'));
    await settle();

    expect(app.news.sent()).toEqual([
      [
        'POST',
        '/api/news/feeds',
        { catalogue_feed: 'le-phare', section: 'general', topic_ids: [] },
      ],
    ]);
    expect(groupUnder('Proposées par Hippo')).toContain('Le Phare');
    expect(isOn(switchOf('Le Phare'))).toBe(true);

    await goBack();
    await press(row('Actualité générale'));
    await settle();
    expect(groupUnder('En français')).toContain('Le Phare');
  });

  test('one that fails opens its page from there, and from « À regarder »', async () => {
    const app = await openGeneral();

    await press(row('The Cape'));
    await settle();
    expect(app.pathname()).toBe('/news/feed/2');
    await goBack();
    await goBack();
    await pressSources();
    await press(row('The Cape'));
    await settle();

    expect(app.pathname()).toBe('/news/feed/2');
  });
});

describe('The page of a topic sets its weight', () => {
  const java = (weight: 'more' | 'normal' | 'less' = 'normal') =>
    aChoices({ topics: [aTopic(7, 'Java et JVM', [1], { weight })], feeds: [aFeed(1, 'Zinc')] });
  const weightTab = (name: string) => page().getByRole('tab', { name });
  const chosen = () =>
    ['Plus', 'Normal', 'Moins'].filter(
      (name) => weightTab(name).props.accessibilityState?.selected === true,
    );

  test('The weight is chosen on the page of a topic', async () => {
    const app = await openNews(java(), { url: '/news/topic/7' });
    expect(groupUnder('Place dans Ta veille')).toEqual([
      'Plus',
      'Normal',
      'Moins',
      'Plus : 3 événements au plus. Normal : 2. Moins : 1.',
    ]);
    expect(chosen()).toEqual(['Normal']);

    await press(weightTab('Plus'));
    await settle();

    expect(app.news.sent()).toEqual([['PATCH', '/api/news/topics/7', { weight: 'more' }]]);
    expect(chosen()).toEqual(['Plus']);
  });

  test('A weight without answer is undone', async () => {
    const app = await openNews(java(), { url: '/news/topic/7' });
    app.news.answer(writeAnswers.never());

    await press(weightTab('Moins'));
    expect(chosen()).toEqual(['Moins']);
    await settle(15_000);

    expect(chosen()).toEqual(['Normal']);
    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');
    await settle(60_000);
    expect(app.news.sent()).toEqual([['PATCH', '/api/news/topics/7', { weight: 'less' }]]);
  });

  test('Offline, the weight is shown and not changed', async () => {
    const app = await openNews(java('less'));
    app.news.networkOff = true;
    await settle(12 * 60_000);
    await pressTab('library');
    await pressTab('today');
    await settle();

    await press(row('Java et JVM'));
    await settle();

    expect(chosen()).toEqual(['Moins']);
    for (const name of ['Plus', 'Normal', 'Moins']) {
      expect(weightTab(name)).toBeDisabled();
    }
    await press(weightTab('Plus'));
    await settle();
    expect(chosen()).toEqual(['Moins']);
    expect(app.news.sent()).toEqual([]);
  });
});
