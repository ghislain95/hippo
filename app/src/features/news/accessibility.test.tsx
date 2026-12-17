// « Ta veille » with VoiceOver, at the largest text size, with the longest values the server
// accepts, and in the console (news-choices-screen).
import { screen } from 'expo-router/testing-library';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { captureConsole } from '@/testing/captureConsole';
import { problem } from '@/testing/fakeNews';
import { writeAnswers } from '@/testing/fakeWrites';
import { pressAlertButton, press, settle, styleOf, within } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import type { NewsChoices } from './choices';
import {
  aChoices,
  aFeed,
  aFound,
  aGeneralFeed,
  aProposedFeed,
  aProposedTopic,
  aTopic,
  failing,
  silent,
  sixteenTopics,
} from './__fixtures__/builders';
import {
  button,
  openNews,
  page,
  pageTexts,
  pressSources,
  row,
  setFontScale,
  typeIn,
} from './__fixtures__/page';

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const LONG_TOPIC = 'Développement web et mobile multiplatef.';
const LONG_SOURCE =
  'Le Quotidien International des Sciences, des Techniques et de leurs Applications, édition du soir';

/** Every kind of row, with long names. */
const everything = (): NewsChoices =>
  aChoices({
    topics: [
      aTopic(1, LONG_TOPIC, [1, 2, 3, 4], { key: 'web', text: 'mot '.repeat(124) }),
      aTopic(2, 'IA', []),
    ],
    feeds: [
      aFeed(1, LONG_SOURCE, { language: 'en' }),
      aFeed(2, 'Panne', failing(3)),
      aFeed(3, 'Muette', silent(99)),
      aFeed(4, 'Arrêtée', { status: 'cut' }),
      aFeed(5, 'Seule', { status: 'unused' }),
      aGeneralFeed(6, 'La Dune'),
      aGeneralFeed(7, 'Le Refus', { link_only: true }),
    ],
    proposed: [
      aProposedTopic('web', LONG_TOPIC, [aProposedFeed('Nouvelle')]),
      aProposedTopic('finance', 'Bourse et investissement', [
        aProposedFeed(LONG_SOURCE, { language: 'en', note: 'Officiel' }),
      ]),
    ],
    general: [aProposedFeed('Le Phare')],
  });

describe('The page is usable with VoiceOver and at any text size', () => {
  test('A source is read with its state', async () => {
    await openNews(
      aChoices({
        topics: [aTopic(1, 'Java', [1])],
        feeds: [aFeed(1, 'The Cape', { language: 'en', ...failing(3) })],
      }),
    );
    await pressSources();

    expect(
      page().getByRole('button', {
        name: 'The Cape, en anglais, Java, ne répond plus depuis 3 jours',
      }),
    ).toBeVisible();
  });

  test('the sides are tabs, the groups have headers, a switch tells its source and state', async () => {
    await openNews(everything());
    expect(page().getByRole('tab', { name: 'Thèmes' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    for (const name of ['Actualités', 'Ce que tu suis', 'Proposés par Hippo']) {
      expect(page().getByRole('header', { name })).toBeVisible();
    }

    await press(row(LONG_TOPIC));
    await settle();
    expect(
      page()
        .getAllByRole('switch')
        .map(({ props }) => [props.accessibilityLabel, props.accessibilityState.checked]),
    ).toEqual([
      ['Arrêtée', false],
      [LONG_SOURCE, true],
      ['Muette', true],
      ['Panne', true],
      ['Nouvelle', false],
    ]);
  });

  type Step = () => Promise<void>;
  const opens =
    (name: string): Step =>
    () =>
      press(row(name));
  const finds =
    (label: string): Step =>
    async () => {
      await typeIn(label, 'korben.info');
      await press(button('Chercher'));
    };
  test.each<[string, string, Step[]]>([
    ['Thèmes', '/news', []],
    ['Sources', '/news', [pressSources]],
    ['Actualité générale', '/news/general', []],
    ['a topic', '/news/topic/1', []],
    ['a source read', '/news/feed/1', []],
    ['a source failing', '/news/feed/2', []],
    ['a source silent', '/news/feed/3', []],
    ['a topic followed', '/news', [opens('Bourse et investissement')]],
    ['a topic created', '/news', [opens('Créer un thème')]],
    ['a topic changed', '/news-topic?id=1', []],
    ['a source added to a topic', '/news-feed?topic=2', []],
    ['a source found', '/news-feed?topic=2', [finds('Adresse du site')]],
    ['a source found from the sources', '/news-feed', [finds('Adresse du site')]],
    ['another address', '/news-feed?address=2', [finds('Nouvelle adresse')]],
  ])('Every control of the page is tall enough: %s', async (_name, url, steps) => {
    await openNews(everything(), {
      url,
      prepare: (news) => {
        news.found = aFound({ name: LONG_SOURCE });
      },
    });
    for (const step of steps) {
      await step();
      await settle();
    }
    await setFontScale(3.1);

    // The sheet with its bar when there is one, else the screen on top of the tab, whose bar is native.
    const shown =
      screen.queryByTestId('news-topic-sheet') ?? screen.queryByTestId('news-feed-sheet');
    const root = shown === null ? within(page().getByTestId(/-screen$/)) : screen;
    const controls = (['button', 'switch', 'checkbox', 'tab'] as const).flatMap((role) =>
      root.queryAllByRole(role),
    );
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      expect([
        control.props.accessibilityLabel,
        Number(styleOf(control).minHeight) >= tokens.sizes.target,
      ]).toEqual([control.props.accessibilityLabel, true]);
    }
    for (const name of root.queryAllByTestId('news-name')) {
      expect(name.props.numberOfLines).toBeUndefined();
    }
  });

  test('twenty topics and a hundred and five sources are all there', async () => {
    const topics = Array.from({ length: 20 }, (_, i) => aTopic(i + 1, `Thème ${i + 1}`, [i + 1]));
    const feeds = Array.from({ length: 105 }, (_, i) =>
      aFeed(i + 1, `Source ${i + 1}`, { status: i < 20 ? 'read' : 'unused' }),
    );
    await openNews(aChoices({ topics, feeds, proposed: sixteenTopics() }));
    expect(pageTexts().filter((text) => text.startsWith('Thème '))).toHaveLength(20);

    await pressSources();

    expect(pageTexts().filter((text) => text.startsWith('Source '))).toHaveLength(105);
  });
});

describe('The page logs nothing', () => {
  test('The page logs no address nor name', async () => {
    const printed = captureConsole();
    const app = await openNews(everything());
    await press(row('Créer un thème'));
    await settle();
    await typeIn('Nom', 'Vélo secret');
    await typeIn("Ce qui t'intéresse, avec tes mots", 'Mots secrets');
    await press(button('Créer'));
    await settle();

    await press(row('Ajouter une source'));
    await settle();
    app.news.answer(problem(400, 'address-not-public', 'secret.example.com'));
    await typeIn('Adresse du site', 'secret.example.com');
    await press(button('Chercher'));
    await settle();
    await press(button('Annuler'));
    await settle();

    app.news.answer(writeAnswers.noAnswer());
    await press(row('Ne plus suivre ce thème'));
    await pressAlertButton('Ne plus suivre');
    await settle();

    expect(app.news.sent()).toHaveLength(3);
    expect(printed()).toBe('');
  });
});
