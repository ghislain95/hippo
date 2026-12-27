// « Tu suis » and the next steps in the edition (edition-screen, news-follow design D14): where
// they come, what stayed quiet, what the screen of a step tells (story-screen), and the line to the
// followed events.
// On the app's real routes and a real copy; every title and medium is fictitious.
import { within } from 'expo-router/testing-library';

import { aFollow, anEdition, type EditionStory } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { goBack, press, styleOf, textOf } from '@/testing/renderApp';
import { contrast } from '@/ui/colour';
import { themeFor } from '@/ui/theme/theme';

import {
  aStory,
  DAY,
  inOrder,
  setFontScale,
  showEdition,
  stories,
  story,
  storyTitles,
  today,
  top,
} from './__fixtures__/edition';
import { accepts } from './__fixtures__/keep';

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const FOLLOW_ID = '01JFOLLOW00000000000000001';
const PREVIOUS = 'À Lorme, les dockers bloquent neuf terminaux';

/** A next step of the followed event `FOLLOW_ID`, its previous step of `previousOn`. */
const aStep = (
  title: string,
  overrides: Partial<EditionStory> = {},
  previousOn: string | null = '2026-12-15',
): EditionStory =>
  aStory(title, {
    follow: {
      id: FOLLOW_ID,
      since: '2026-12-14',
      previous: previousOn === null ? null : { date: previousOn, title: PREVIOUS },
    },
    ...overrides,
  });

const followedSection = () => within(today().getByTestId('followed-section'));
const hasFollowed = () => today().queryByTestId('followed-section') !== null;

describe('The edition is scanned by its titles and has an end', () => {
  test('The next steps come first and are counted', async () => {
    await showEdition({
      followed: [aStep('Port de Lorme : un accord')],
      general: stories(2),
      tech: [aStory('Brumal 5.0 est sorti', { topic: 'Java et JVM' })],
    });

    expect(
      inOrder(
        "L'édition du matin",
        '4 événements · 1 min · 4 non lues',
        'Tu suis',
        'Port de Lorme : un accord',
        'Actualités',
        'Actualité 1',
        'Ta veille',
      ),
    ).toBe(true);
  });
});

describe('« Tu suis » holds the next steps and says what stayed quiet', () => {
  test('A next step and two quiet follows', async () => {
    await showEdition({ followed: [aStep('Port de Lorme : un accord')], followed_quiet: 2 });

    const shown = followedSection();
    expect(storyTitles()[0]).toBe('Port de Lorme : un accord');
    expect(shown.getByText('Du nouveau depuis hier')).toBeVisible();
    expect(story('Port de Lorme : un accord').props.accessibilityLabel).toMatch(
      /^Port de Lorme : un accord, du nouveau depuis hier, /,
    );
    expect(
      shown.getByText('Rien de nouveau sur les 2 autres nouvelles que tu suis.'),
    ).toBeVisible();
  });

  test('a previous step of an older day is named by it', async () => {
    await showEdition({ followed: [aStep('Port de Lorme', {}, '2026-12-12')], followed_quiet: 1 });

    expect(followedSection().getByText('Du nouveau depuis le 12 décembre')).toBeVisible();
    expect(
      followedSection().getByText("Rien de nouveau sur l'autre nouvelle que tu suis."),
    ).toBeVisible();
  });

  test('A quiet morning is one line', async () => {
    await showEdition({ followed_quiet: 1 });

    expect(allIn(today().getByTestId('followed-section'))).toEqual([
      'Tu suis',
      'Rien de nouveau sur la nouvelle que tu suis.',
    ]);
  });

  test('three quiet followed events are counted', async () => {
    await showEdition({ followed_quiet: 3 });

    expect(
      followedSection().getByText('Rien de nouveau sur les 3 nouvelles que tu suis.'),
    ).toBeVisible();
  });

  test('A morning without the AI says it could not look', async () => {
    await showEdition({ followed_quiet: null });

    expect(
      followedSection().getByText("L'IA n'a pas pu chercher la suite des nouvelles que tu suis."),
    ).toBeVisible();
  });

  test('beside a next step, it could not look for the others', async () => {
    await showEdition({ followed: [aStep('Port de Lorme')], followed_quiet: null });

    expect(
      followedSection().getByText(
        "L'IA n'a pas pu chercher la suite des autres nouvelles que tu suis.",
      ),
    ).toBeVisible();
  });

  test('Without follows there is no « Tu suis »', async () => {
    await showEdition({ followed_quiet: 0 });
    expect(hasFollowed()).toBe(false);

    const { followed_quiet: _, ...older } = anEdition(DAY);
    await showEdition([older as ReturnType<typeof anEdition>]);
    expect(hasFollowed()).toBe(false);
    expect(today().queryByText('Tu suis')).toBeNull();
  });

  test('A next step does not fold the general news', async () => {
    await showEdition({
      followed: [aStep('Suite 1'), aStep('Suite 2')],
      general: stories(6),
    });

    expect(storyTitles()).toEqual([
      'Suite 1',
      'Suite 2',
      ...Array.from({ length: 6 }, (_, i) => `Actualité ${i + 1}`),
    ]);
    expect(today().queryByText(/^Voir les/)).toBeNull();
  });
});

describe('The screen of a next step shows what the media disagree on and what came before', () => {
  const lorme = aStep('Port de Lorme : un accord', {
    articles: ['La Dune', 'Octet', 'Le Marais'].map(accepts),
    sentences: [
      { text: 'Un accord a été signé mercredi soir.', kind: 'fact', sources: [1, 2] },
      {
        text: 'Selon La Dune, 11 terminaux ont rouvert ; selon Le Marais, 7.',
        kind: 'disagreement',
        sources: [1, 3],
      },
      { text: 'La prime de nuit augmente.', kind: 'fact', sources: [1] },
    ],
  });

  test('A next step tells its disagreement and its previous step', async () => {
    const app = await showEdition(
      { followed: [lorme], followed_quiet: 0 },
      { follows: [aFollow({ id: FOLLOW_ID, title: lorme.title })] },
    );

    await press(story('Port de Lorme : un accord'));

    const drawn = storyScreenTexts();
    const from = drawn.indexOf('Un accord a été signé mercredi soir.');
    expect(drawn.slice(from, drawn.indexOf(PREVIOUS) + 1)).toEqual([
      'Un accord a été signé mercredi soir.',
      'La Dune +1',
      'La prime de nuit augmente.',
      'La Dune',
      'Les médias ne disent pas la même chose',
      'Selon La Dune, 11 terminaux ont rouvert ; selon Le Marais, 7.',
      'La Dune +1',
      'Hier',
      PREVIOUS,
    ]);
    expect(
      within(top().getByTestId('disagreement')).getByRole('button', {
        name: 'La Dune\u00a0+1, avec Le Marais',
      }),
    ).toBeVisible();
    expect(
      top().getByRole('header', { name: 'Les médias ne disent pas la même chose' }),
    ).toBeVisible();
    expect(top().getByTestId('previous-step').props.accessibilityLabel).toBe(
      `Avant, hier\u00a0: ${PREVIOUS}`,
    );

    await press(top().getByRole('button', { name: 'Voir le fil, Port de Lorme : un accord' }));

    expect(app.pathname()).toBe(`/follows/${FOLLOW_ID}`);
    expect(top().getByRole('header', { name: 'Port de Lorme : un accord' })).toBeVisible();
  });

  test.each(['light', 'dark'] as const)(
    'The card of a disagreement is seen on the page, in %s',
    async (scheme) => {
      const { accent, surface, text, warning } = themeFor(scheme).colors;
      await showEdition({ followed: [lorme], followed_quiet: 0 }, { themeChoice: scheme });

      await press(story('Port de Lorme : un accord'));

      const { backgroundColor, borderColor, borderWidth } = styleOf(
        top().getByTestId('disagreement'),
      );
      expect(Number(borderWidth)).toBeGreaterThan(0);
      expect(contrast(String(borderColor), surface)).toBeGreaterThanOrEqual(1.5);
      for (const colour of [text, warning, accent]) {
        expect(contrast(colour, String(backgroundColor))).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  test('A next step without disagreement shows none', async () => {
    await showEdition({ followed: [aStep('Port de Lorme')] });

    await press(story('Port de Lorme'));

    expect(top().queryByText('Les médias ne disent pas la même chose')).toBeNull();
    expect(top().getByText('Hier')).toBeVisible();
  });

  test('a next step without a step before shows no previous one', async () => {
    await showEdition({ followed: [aStep('Port de Lorme', {}, null)] });

    expect(followedSection().getByText('Du nouveau')).toBeVisible();
    await press(story('Port de Lorme'));

    expect(top().queryByTestId('previous-step')).toBeNull();
    expect(top().getByRole('button', { name: 'Voir le fil, Port de Lorme' })).toBeVisible();
  });
});

describe('The line under the edition opens the followed events', () => {
  test('The line counts the active follows', async () => {
    const follows = [
      ...Array.from({ length: 3 }, () => aFollow()),
      aFollow({ stopped_at: '2026-12-10T05:00:00Z', stopped_by: 'quiet' }),
    ];
    const app = await showEdition(
      [anEdition(DAY, { read_at: '2026-12-16T06:00:00Z' }), anEdition('2026-12-15')],
      { follows },
    );
    expect(inOrder('Nouvelles suivies · 3', 'Matins précédents')).toBe(true);

    await press(today().getByRole('button', { name: 'Nouvelles suivies · 3' }));
    expect(app.pathname()).toBe('/follows');
    await goBack();

    expect(app.pathname()).toBe('/');
  });

  test('Without any follow there is no line', async () => {
    await showEdition({});

    expect(today().queryByText(/^Nouvelles suivies/)).toBeNull();
  });
});

/** Every text under `root`, in order. */
function allIn(root: Parameters<typeof within>[0]): string[] {
  return within(root)
    .queryAllByText(/.+/)
    .map((node) => textOf(node));
}

/** Every text drawn on the screen of the event on top of Aujourd'hui, in order. */
function storyScreenTexts(): string[] {
  return within(top().getByTestId('story-screen'))
    .queryAllByText(/.+/)
    .map((node) => textOf(node).replaceAll('\u00a0', ' '));
}
