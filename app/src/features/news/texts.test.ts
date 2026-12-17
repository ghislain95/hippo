import {
  aChoices,
  aFeed,
  aTopic,
  daysAgo,
  failing,
  fiveTopics,
  NOW,
  silent,
} from './__fixtures__/builders';
import {
  costText,
  describeFound,
  factsOf,
  failureText,
  feedLabel,
  languageBadge,
  languageText,
  nameError,
  paceText,
  retainedText,
  sourceCount,
  stateText,
  usersText,
  wordsError,
} from './texts';

const now = Date.parse(NOW);

describe('paceText', () => {
  test.each([
    [null, null],
    [0, 'aucun article en 7 jours'],
    [1, '1 par semaine'],
    [6, '6 par semaine'],
    [7, '1 par jour'],
    [10, '1 par jour'],
    [49, '7 par jour'],
    [770, '110 par jour'],
  ])('%s articles a week: %s', (perWeek, text) => {
    expect(paceText(perWeek)).toBe(text);
  });
});

describe('languages', () => {
  test.each([
    ['fr', null, 'en français'],
    ['en', 'EN', 'en anglais'],
    ['de', 'DE', 'en allemand'],
    ['eo', 'EO', 'en langue « eo »'],
    [null, null, null],
  ])('%s: badge %s, read « %s »', (language, badge, text) => {
    expect(languageBadge(language)).toBe(badge);
    expect(languageText(language)).toBe(text);
  });
});

describe('counts', () => {
  test.each([
    [0, 'aucun retenu en 30 jours', '0 source'],
    [1, '1 retenu en 30 jours', '1 source'],
    [2, '2 retenus en 30 jours', '2 sources'],
  ])('%s', (count, retained, sources) => {
    expect(retainedText(count)).toBe(retained);
    expect(sourceCount(count)).toBe(sources);
  });
});

describe('stateText', () => {
  test.each([
    ['read', aFeed(1, 'A'), null],
    ['cut', aFeed(1, 'A', { status: 'cut' }), 'Coupée'],
    ['unused', aFeed(1, 'A', { status: 'unused' }), "Plus lue : aucun thème ne l'utilise"],
    ['failing for a day and some', aFeed(1, 'A', failing(1.5)), 'Ne répond plus depuis 1 jour'],
    ['failing for three days', aFeed(1, 'A', failing(3)), 'Ne répond plus depuis 3 jours'],
    ['silent', aFeed(1, 'A', silent(99)), 'Rien de neuf depuis 99 jours'],
    // The first 24 hours of a failure are not told as one.
    ['read, failing since 7:00', aFeed(1, 'A', { failing_since: daysAgo(0.1) }), null],
    ['new', aFeed(1, 'A', { last_attempt_at: null }), 'Lue dans les 15 minutes'],
  ])('%s', (_name, feed, text) => {
    expect(stateText(feed, now)?.replaceAll(' ', ' ') ?? null).toBe(text);
  });
});

describe('usersText', () => {
  const choices = (count: number, usedBy: number) =>
    aChoices({
      topics: fiveTopics()
        .slice(0, count)
        .map((topic, i) => ({ ...topic, feed_ids: i < usedBy ? [1] : [] })),
    });

  test('the names of its topics, or their number when they all use it', () => {
    expect(usersText(choices(5, 2), 1)).toBe('Java et JVM, IA pour le dev');
    expect(usersText(choices(5, 5), 1)).toBe('Tes 5 thèmes');
    // Two names are as short as their number.
    expect(usersText(choices(2, 2), 1)).toBe('Java et JVM, IA pour le dev');
    expect(usersText(choices(5, 0), 1)).toBeNull();
  });
});

describe('feedLabel', () => {
  test('a source is read with its language, its topics and its state', () => {
    const feed = aFeed(1, 'The Cape', { language: 'en', ...failing(3) });
    const choices = aChoices({ topics: [aTopic(1, 'Java', [1])], feeds: [feed] });
    expect(feedLabel(feed, usersText(choices, 1), now)).toBe(
      'The Cape, en anglais, Java, ne répond plus depuis 3 jours',
    );
  });
});

describe('failureText', () => {
  test('each reason has its words, an unknown one too', () => {
    const reasons = ['status', 'timeout', 'not_feed', 'blocked', 'unreachable', 'network'] as const;
    const said = [...reasons, null, 'later' as 'status'].map(failureText);
    expect(said[0]).toBe('Le site renvoie une erreur.');
    expect(new Set(said.slice(0, 6)).size).toBe(6);
    expect(said[6]).toBe(said[7]);
  });
});

describe('factsOf', () => {
  test('a source read tells what it brings and its site', () => {
    expect(factsOf(aFeed(1, 'La Dune', { retained: 6 }), now)).toEqual([
      ['Retenus en 30 jours', '6'],
      ['Dernier article', 'Hier, 10:00'],
      ['Site', 'la-dune.example.com'],
    ]);
  });

  test('one that fails, from the first hour, tells its last answer and its last attempt', () => {
    const feed = aFeed(1, 'La Dune', {
      ...failing(3),
      last_success_at: null,
      last_attempt_at: null,
      last_article_at: null,
    });
    expect(factsOf(feed, now)).toEqual([
      ['Dernière réponse', 'Jamais'],
      ['Prochaine lecture', 'Dans les 15 minutes'],
      ['Retenus en 30 jours', '2'],
      ['Site', 'la-dune.example.com'],
    ]);
  });
});

describe('when a source is asked', () => {
  const rows = (overrides: Parameters<typeof aFeed>[2]) =>
    factsOf(aFeed(1, 'La Dune', overrides), now).map(([label]) => label);

  test('one that is cut or unused tells no reading to come nor failed', () => {
    const asked = { ...failing(3), last_attempt_at: null };
    for (const status of ['cut', 'unused'] as const) {
      expect(rows({ ...asked, status })).toEqual([
        'Retenus en 30 jours',
        'Dernier article',
        'Site',
      ]);
    }
    expect(rows({ last_attempt_at: null })[0]).toBe('Prochaine lecture');
  });

  test('a source without a site has no line for it', () => {
    expect(rows({ site: '' })).not.toContain('Site');
  });
});

describe('describeFound', () => {
  test('its language and pace, the language alone, or nothing known', () => {
    expect(describeFound({ language: 'fr', articles_per_week: 49 })).toBe(
      'En français, 7 par jour',
    );
    expect(describeFound({ language: null, articles_per_week: 3 })).toBe('3 par semaine');
    expect(describeFound({ language: 'en', articles_per_week: 0 })).toBe(
      'En anglais, aucun article en 7 jours',
    );
  });
});

describe('the name and the words of a topic', () => {
  test('a limit counts characters once the white space is collapsed', () => {
    expect(nameError(`  ${'é'.repeat(40)}  `)).toBeNull();
    expect(nameError('🚲'.repeat(40))).toBeNull();
    expect(nameError('é'.repeat(41))).toBe('40 caractères au plus. Il y en a 41.');
    expect(wordsError(`${'a'.repeat(249)}   \n ${'b'.repeat(250)}`)).toBeNull();
    expect(wordsError('a'.repeat(501))).toBe('500 caractères au plus. Il y en a 501.');
  });
});

test('costText writes both amounts to the cent', () => {
  expect(costText({ editions_cost_usd: 0.4121, editions_cap_usd: 1.5 })).toBe('0,41 $ sur 1,50 $');
});
