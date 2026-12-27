// The page of a source, read, cut, failing or silent (news-choices-screen).
import { screen } from 'expo-router/testing-library';

import { tearDown } from '@/features/offline/__fixtures__/harness';
import { problem } from '@/testing/fakeNews';
import { writeAnswers } from '@/testing/fakeWrites';
import { alertsShown, goBack, press, settle, styleOf } from '@/testing/renderApp';
import { contrast } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';

import {
  aChoices,
  aFeed,
  aGeneralFeed,
  aProposedFeed,
  aProposedTopic,
  aTopic,
  failing,
  silent,
} from './__fixtures__/builders';
import {
  focused,
  groupUnder,
  isOn,
  openNews,
  page,
  pageTexts,
  pressSources,
  queryRow,
  row,
  switchOf,
  tickOf,
} from './__fixtures__/page';

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

const READ = 'Lire cette source';
const RETRY = 'Réessayer maintenant';
const CHANGE = "Changer l'adresse";
const CUT = 'Couper cette source';

describe('The page of a source ties it to topics and cuts it', () => {
  test('A source is tied from its own page', async () => {
    const app = await openNews(
      aChoices({
        topics: [aTopic(1, 'Java', [1]), aTopic(2, 'Vélo')],
        feeds: [aFeed(1, 'Zinc', { language: 'en', articles_per_week: 35, retained: 6 })],
      }),
    );
    await pressSources();
    await press(row('Zinc'));
    await settle();
    expect(page().getByText('En anglais, 5 par jour')).toBeVisible();
    expect(pageTexts()).toEqual(
      expect.arrayContaining(['Retenus en 30 jours', '6', 'Site', 'zinc.example.com']),
    );
    expect(isOn(tickOf('Java'))).toBe(true);
    expect(isOn(tickOf('Vélo'))).toBe(false);

    await press(tickOf('Vélo'));
    await settle();
    expect(app.news.sent()).toEqual([['PUT', '/api/news/topics/2/feeds/1', null]]);
    expect(isOn(tickOf('Vélo'))).toBe(true);

    await goBack();
    await press(page().getByRole('tab', { name: 'Thèmes' }));
    await press(row('Vélo'));
    await settle();
    expect(isOn(switchOf('Zinc'))).toBe(true);
  });

  test('A source is cut everywhere', async () => {
    const app = await openNews(
      aChoices({
        topics: [aTopic(1, 'Java', [1]), aTopic(2, 'Vélo', [1])],
        feeds: [aFeed(1, 'Zinc')],
      }),
    );
    await pressSources();
    await press(row('Zinc'));
    await settle();

    await press(switchOf(READ));
    await settle();

    expect(app.news.sent()).toEqual([['PATCH', '/api/news/feeds/1', { active: false }]]);
    expect(isOn(switchOf(READ))).toBe(false);
    await goBack();
    expect(groupUnder('Coupées')).toContain('Zinc');
    await press(page().getByRole('tab', { name: 'Thèmes' }));
    for (const topic of ['Java', 'Vélo']) {
      await press(row(topic));
      await settle();
      expect(isOn(switchOf('Zinc'))).toBe(false);
      expect(groupUnder('Ses sources')).toContain('Coupée');
      await goBack();
    }
  });

  test('without any topic, it says that it is no longer read', async () => {
    await openNews(
      aChoices({
        topics: [aTopic(1, 'Java')],
        feeds: [aFeed(1, 'Zinc', { status: 'unused' })],
      }),
      { url: '/news/feed/1' },
    );

    expect(page().getByText("Plus lue : aucun thème ne l'utilise.")).toBeVisible();
  });

  test('Cutting a source moves nothing on its page', async () => {
    await openNews(aChoices({ topics: [aTopic(1, 'Java', [1])], feeds: [aFeed(1, 'Zinc')] }), {
      url: '/news/feed/1',
    });
    const down = () => {
      const texts = pageTexts();
      return texts.slice(0, texts.indexOf('En bref'));
    };
    const before = down();
    expect(before).toContain('En français, 1 par jour');

    await press(switchOf(READ));
    await settle();
    expect(isOn(switchOf(READ))).toBe(false);
    expect(down()).toEqual(before);

    await press(switchOf(READ));
    await settle();
    expect(isOn(switchOf(READ))).toBe(true);
    expect(down()).toEqual(before);
    // Told below, where nothing else moves.
    expect(groupUnder('En bref')).toEqual(
      expect.arrayContaining(['Prochaine lecture', 'Dans les 15 minutes']),
    );
  });

  test('a source without a site has no empty line for it', async () => {
    await openNews(aChoices({ feeds: [aGeneralFeed(1, 'La Dune', { site: '' })] }), {
      url: '/news/feed/1',
    });

    expect(pageTexts()).not.toContain('Site');
  });

  test('a cut without answer is given up after fifteen seconds', async () => {
    const app = await openNews(aChoices({ feeds: [aGeneralFeed(1, 'La Dune')] }), {
      url: '/news/feed/1',
    });
    app.news.answer(writeAnswers.never());

    await press(switchOf(READ));
    await settle(15_000);

    expect(isOn(switchOf(READ))).toBe(true);
    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');
  });

  test('a general source shows no topic', async () => {
    await openNews(aChoices({ topics: [aTopic(1, 'Java')], feeds: [aGeneralFeed(1, 'La Dune')] }), {
      url: '/news/feed/1',
    });

    expect(page().queryByText('Utilisée par')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  test('a link-only source offers only the topics Hippo proposes it for', async () => {
    await openNews(
      aChoices({
        topics: [aTopic(1, 'Entreprises', [], { key: 'companies' }), aTopic(2, 'Vélo')],
        feeds: [aFeed(1, 'Le Refus', { link_only: true, status: 'unused' })],
        proposed: [
          aProposedTopic('companies', 'Entreprises', [aProposedFeed('Le Refus', { feed_id: 1 })]),
        ],
      }),
      { url: '/news/feed/1' },
    );

    expect(tickOf('Entreprises')).toBeVisible();
    expect(screen.queryByRole('checkbox', { name: /Vélo/ })).toBeNull();
    expect(page().getByText(/ce site refuse que l'IA le lise/)).toBeVisible();
  });

  test('a source that is gone says so', async () => {
    await openNews(aChoices(), { url: '/news/feed/7' });
    expect(page().getByText("Cette source n'existe plus.")).toBeVisible();
  });
});

describe('A failure and a silence are told apart', () => {
  const choices = (state: Parameters<typeof aFeed>[2]) =>
    aChoices({ topics: [aTopic(1, 'Java', [1])], feeds: [aFeed(1, 'Zinc', state)] });

  test('A failing source is tried again', async () => {
    const app = await openNews(choices(failing(3)), { url: '/news/feed/1' });
    expect(page().getByText('Ne répond plus depuis 3 jours')).toBeVisible();
    expect(page().getByText(/Le site renvoie une erreur\..*une fois par jour/)).toBeVisible();
    expect(pageTexts()).toEqual(
      expect.arrayContaining([
        'Dernière réponse',
        'Lundi, 10:00',
        'Dernier essai',
        "Aujourd'hui, 10:00",
      ]),
    );
    const held = app.news.hold();
    app.news.answer(held.answer);
    focused();

    await press(row(RETRY));
    expect(page().getByText('Essai en cours…')).toBeVisible();
    app.news.choices = choices({});
    held.release(writeAnswers.ok(aFeed(1, 'Zinc', { last_attempt_at: null })));
    await settle();

    expect(app.news.sent()).toEqual([['POST', '/api/news/feeds/1/retry', null]]);
    expect(page().queryByText(/Ne répond plus/)).toBeNull();
    expect(isOn(switchOf(READ))).toBe(true);
    // The button pressed is gone: VoiceOver goes to what takes its place.
    expect(focused()).toEqual([READ]);
  });

  test('a retry may last longer than another change', async () => {
    const app = await openNews(choices(failing(3)), { url: '/news/feed/1' });
    const held = app.news.hold();
    app.news.answer(held.answer);

    await press(row(RETRY));
    await settle(30_000);

    expect(app.news.requests.at(-1)?.aborted).toBe(false);
    await settle(10_000);
    expect(app.news.requests.find(({ path }) => path.endsWith('/retry'))?.aborted).toBe(true);
    expect(alertsShown().at(-1)?.title).toBe('Pas de réseau');
  });

  test('A failing source still fails', async () => {
    const app = await openNews(choices(failing(3)), { url: '/news/feed/1' });
    app.news.answer(problem(409, 'site-unreachable'));

    await press(row(RETRY));
    await settle();

    expect(page().getByText('Le site ne répond toujours pas.')).toBeVisible();
    expect(alertsShown()).toEqual([]);
    for (const gesture of [RETRY, CHANGE, CUT]) {
      expect(row(gesture)).toBeEnabled();
    }
  });

  test('a failing source is cut from its page', async () => {
    const app = await openNews(choices(failing(3)), { url: '/news/feed/1' });
    focused();

    await press(row(CUT));
    await settle();

    expect(app.news.sent()).toEqual([['PATCH', '/api/news/feeds/1', { active: false }]]);
    expect(isOn(switchOf(READ))).toBe(false);
    expect(focused()).toEqual([READ]);
  });

  test('a source that answers keeps the focus of VoiceOver where it is once cut', async () => {
    await openNews(choices({}), { url: '/news/feed/1' });
    focused();

    await press(switchOf(READ));
    await settle();

    expect(isOn(switchOf(READ))).toBe(false);
    expect(focused()).toEqual([]);
  });

  test('a source turned on while it still fails says so to VoiceOver', async () => {
    await openNews(choices({ ...failing(3), status: 'cut' }), { url: '/news/feed/1' });
    focused();

    await press(switchOf(READ));
    await settle();

    expect(page().getByText('Ne répond plus depuis 3 jours')).toBeVisible();
    expect(focused()).toEqual([expect.stringMatching(/^Ne répond plus depuis 3 jours\./)]);
  });

  test('A silent source is not an alert', async () => {
    await openNews(choices(silent(99)), { url: '/news/feed/1' });

    expect(page().getByText('Rien de neuf depuis 99 jours')).toBeVisible();
    expect(page().getByText("Ce n'est pas une panne.")).toBeVisible();
    expect(page().getByText(/rien publié depuis le 9 septembre/)).toBeVisible();
    expect(queryRow(RETRY)).toBeNull();
    expect(queryRow(CHANGE)).toBeNull();
    expect(row(CUT)).toBeEnabled();
  });

  test.each(['light', 'dark'] as const)(
    'The card of a failure is seen on the page, in %s',
    async (scheme) => {
      const { background, surface, text, warning } = themeFor(scheme).colors;
      const card = () => styleOf(page().getByTestId('feed-trouble'));

      await openNews(choices(failing(3)), { url: '/news/feed/1', themeChoice: scheme });
      const { backgroundColor, borderColor, borderWidth } = card();
      expect(Number(borderWidth)).toBeGreaterThan(0);
      expect(contrast(String(borderColor), background)).toBeGreaterThanOrEqual(1.5);
      for (const colour of [text, warning]) {
        expect(contrast(colour, String(backgroundColor))).toBeGreaterThanOrEqual(4.5);
      }
      await tearDown();

      await openNews(choices(silent(99)), { url: '/news/feed/1', themeChoice: scheme });
      expect(card().borderWidth).toBeUndefined();
      expect(card().backgroundColor).toBe(surface);
    },
  );

  test('a failure of a few hours tells its last attempt, without an alert', async () => {
    await openNews(
      choices({ failing_since: '2026-12-17T06:00:00Z', last_attempt_at: '2026-12-17T08:00:00Z' }),
      { url: '/news/feed/1' },
    );

    expect(page().queryByText(/Ne répond plus/)).toBeNull();
    expect(pageTexts()).toEqual(expect.arrayContaining(['Dernier essai', "Aujourd'hui, 09:00"]));
    expect(isOn(switchOf(READ))).toBe(true);
  });
});
