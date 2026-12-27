// The list and the thread of the followed events (follow-screens, news-follow design D14): what
// each says, read without network; the gesture of the thread. On the app's real routes, a real copy
// and a real queue; every title is fictitious.
import { act } from 'expo-router/testing-library';
import { router } from 'expo-router';
import { AccessibilityInfo, Linking } from 'react-native';

import { aFollow, aFollowStep, followHeadOf } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { allTexts, goBack, press, settle, styleOf, textOf, within } from '@/testing/renderApp';
import { writeAnswers } from '@/testing/fakeWrites';
import { holdPress, takeByScroll } from '@/testing/press';
import tokens from '@/ui/theme/tokens.json';

import {
  DAY,
  setFontScale,
  showEdition,
  story,
  top,
} from '@/features/edition/__fixtures__/edition';
import { accepts, control } from '@/features/edition/__fixtures__/keep';

import {
  anEditionToFollow,
  followOf,
  FollowServer,
  followsSent,
  pressAndWait,
  showFollowing,
  sync,
} from './__fixtures__/follow';

const openURL = () => jest.mocked(Linking.openURL);

beforeEach(() => {
  openURL().mockReset().mockResolvedValue(undefined);
});

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const ON_17 = '2026-12-17T07:00:00+01:00';
const textsOf = (testID: string) =>
  allTexts(top().getByTestId(testID)).map((node) => textOf(node).replaceAll(' ', ' '));
const rowLabels = () =>
  top()
    .queryAllByTestId('follow-row')
    .map((row) => String(row.props.accessibilityLabel).replaceAll('\u00a0', ' '));

describe('The list of the followed events tells what moved', () => {
  test('The list tells each state', async () => {
    const stoppedAlone = aFollow({
      title: 'Norvane rachète les chantiers',
      stopped_at: '2026-12-10T04:30:00Z',
      stopped_by: 'quiet',
      quiet_mornings: 14,
    });
    const fresh = aFollow({
      title: 'Port de Lorme : un accord',
      thread: [aFollowStep('2026-12-17'), aFollowStep('2026-12-16')],
    });
    const sinceTwelfth = aFollow({
      title: "Pont de Corval : l'enquête",
      thread: [aFollowStep('2026-12-12'), aFollowStep('2026-12-11')],
      quiet_mornings: 5,
    });
    const sinceYesterday = aFollow({
      title: 'Brumal 5.1 : une faille corrigée',
      thread: [aFollowStep('2026-12-16'), aFollowStep('2026-12-15')],
      quiet_mornings: 1,
    });
    await showEdition([], {
      now: ON_17,
      initialUrl: '/follows',
      // In disorder: the list puts them in their order.
      follows: [stoppedAlone, sinceTwelfth, sinceYesterday, fresh],
    });

    const texts = textsOf('follows-screen');
    expect(texts).toEqual([
      '3 sur 10 au plus. Pas de notification.',
      'Suivies',
      'Port de Lorme : un accord',
      'Du nouveau ce matin',
      'Brumal 5.1 : une faille corrigée',
      'Rien de nouveau depuis hier',
      "Pont de Corval : l'enquête",
      "Rien de nouveau depuis le 12 décembre · s'arrête seule le 26",
      'Arrêtées',
      'Norvane rachète les chantiers',
      'Sans nouvelle pendant 14 jours · effacée le 9 janvier',
    ]);
    expect(top().getByRole('header', { name: 'Suivies' })).toBeVisible();
    expect(top().getByRole('header', { name: 'Arrêtées' })).toBeVisible();

    await press(top().getByRole('button', { name: /^Brumal 5\.1/ }));
    expect(top().getByRole('header', { name: 'Brumal 5.1 : une faille corrigée' })).toBeVisible();
  });

  test('A follow made this morning waits for the next edition', async () => {
    const fresh = aFollow({
      title: 'Port de Lorme : un accord',
      thread: [aFollowStep('2026-12-17'), aFollowStep('2026-12-16')],
    });
    const madeThisMorning = aFollow({
      title: 'Valbrune rouvre son musée',
      thread: [aFollowStep('2026-12-17')],
    });
    const sinceYesterday = aFollow({
      title: 'Brumal 5.1 : une faille corrigée',
      thread: [aFollowStep('2026-12-16'), aFollowStep('2026-12-15')],
      quiet_mornings: 1,
    });
    await showEdition([], {
      now: ON_17,
      initialUrl: '/follows',
      // In disorder: the list puts them in their order.
      follows: [sinceYesterday, madeThisMorning, fresh],
    });

    expect(rowLabels()).toEqual([
      'Port de Lorme : un accord, Du nouveau ce matin, 2 matins avec du nouveau',
      'Valbrune rouvre son musée, Dès la prochaine édition',
      'Brumal 5.1 : une faille corrigée, Rien de nouveau depuis hier, 2 matins avec du nouveau',
    ]);
  });

  test('a stop made here is dated by the gesture, and a waiting follow says so', async () => {
    const lorme = followOf('2026-12-16', 1, { title: 'Lorme suivie' });
    const server = new FollowServer({ follows: [lorme], down: true });
    await showEdition(server.options().editions ?? [], server.options());
    await press(story('Lorme'));
    await pressAndWait(control('Suivie'));
    await goBack();
    await press(story('Corval'));
    await pressAndWait(top().getByRole('button', { name: 'Suivre, Corval' }));

    await act(async () => router.navigate('/follows'));

    expect(rowLabels()).toEqual([
      'Corval, Sur cet iPhone. Partira au retour du réseau.',
      'Lorme suivie, Arrêtée le 16 décembre · effacée le 15 janvier',
    ]);
  });

  test('An empty list says how to follow', async () => {
    await showEdition([anEditionToFollow()], {
      follows: [],
      writes: (writes) => {
        // The mark « read » of the event opened is answered; its follow is refused.
        writes.fallback = ({ path }) =>
          path === '/api/follows'
            ? writeAnswers.problem(409, 'urn:hippo:problem:news-limit')
            : writeAnswers.ok({});
      },
    });
    await press(story('Lorme'));
    await pressAndWait(control('Suivre'));

    await act(async () => router.navigate('/follows'));

    expect(top().getByRole('header', { name: 'Aucune nouvelle suivie' })).toBeVisible();
    expect(top().getByText("Ouvre un événement de l'édition et touche « Suivre ».")).toBeVisible();
  });
});

describe('Each story shows its mornings on a thread of ink', () => {
  const hidden = { includeHiddenElements: true };
  /** The steps inked and the dots of each card, in steps of its fourteen; which one stands out. */
  const threads = () =>
    top()
      .getAllByTestId('follow-row')
      .map((row) => {
        const stepOf = (share: unknown) => Math.round((parseFloat(String(share)) * 14) / 100);
        const ink = within(row).queryByTestId('story-thread-ink', hidden);
        const dots = within(row).getAllByTestId('story-thread-dot', hidden);
        return {
          tip: ink === null ? 0 : stepOf(styleOf(ink).width),
          dots: dots.map((dot) => stepOf(styleOf(dot).left)),
          marked: dots.findIndex(
            (dot) => within(dot).queryByTestId('story-thread-ring', hidden) !== null,
          ),
        };
      });
  const inks = () =>
    top()
      .getAllByTestId('story-thread-dot', hidden)
      .map((dot) => styleOf(dot.children.at(-1) as typeof dot).backgroundColor);
  const show = (follow: ReturnType<typeof aFollow>, now = ON_17) =>
    showEdition([], { now, initialUrl: '/follows', follows: [follow] });
  const onDays = (...days: string[]) => days.map((day) => aFollowStep(`2026-12-${day}`));

  test('A story has a dot for each morning that moved', async () => {
    await show(aFollow({ title: 'Lorme', thread: onDays('17', '16', '13', '12') }));

    expect(threads()).toEqual([{ tip: 5, dots: [0, 1, 4, 5], marked: 3 }]);
    expect(new Set(inks())).toEqual(new Set([tokens.colors.light.accent]));
    expect(rowLabels()).toEqual(['Lorme, Du nouveau ce matin, 4 matins avec du nouveau']);
  });

  test('before the edition of the day is due, this morning is still the one before', async () => {
    const thread = onDays('17', '16');
    await show(aFollow({ title: 'Lorme', thread }), '2026-12-18T04:00:00+01:00');

    expect(threads()).toEqual([{ tip: 1, dots: [0, 1], marked: 1 }]);
  });

  test('A quiet story keeps its last dot', async () => {
    const quiet = aFollow({ title: 'Lorme', thread: onDays('14', '01'), quiet_mornings: 13 });
    await show(quiet, '2026-12-31T07:00:00+01:00');

    expect(threads()).toEqual([{ tip: 14, dots: [0], marked: -1 }]);
  });

  test('A stopped story ends on the day it stopped', async () => {
    await show(
      aFollow({
        title: 'Lorme',
        thread: onDays('03', '01'),
        stopped_at: '2026-12-06T09:00:00Z',
        stopped_by: 'user',
      }),
    );

    expect(threads()).toEqual([{ tip: 5, dots: [0, 2], marked: -1 }]);
    expect(new Set(inks())).toEqual(new Set([tokens.colors.light.textMuted]));
  });
});

describe('Nothing that lived has left the followed events', () => {
  test('Nothing that lived has left the followed events', async () => {
    const thread = ['17', '16', '15'].map((day) => aFollowStep(`2026-12-${day}`));
    await showEdition([], {
      now: ON_17,
      initialUrl: '/follows',
      follows: [aFollow({ title: 'Lorme', thread })],
    });
    const card = top().getByTestId('follow-row');
    expect(styleOf(card).boxShadow).toBeTruthy();

    await holdPress(card);
    expect(within(card).getAllByTestId('ink-drop', { includeHiddenElements: true })).toHaveLength(
      1,
    );
    await takeByScroll(card);
    await press(card);

    const steps = top().getAllByTestId('thread-step');
    expect(steps).toHaveLength(3);
    const marks = steps.map((step) => {
      const [dot, line] = (step.children[0] as typeof step).children as (typeof step)[];
      return [styleOf(dot!).backgroundColor, line !== undefined];
    });
    const { accent, border } = tokens.colors.light;
    expect(marks).toEqual([
      [accent, true],
      [border, true],
      [border, false],
    ]);
  });
});

describe('The thread is read without network', () => {
  const lorme = aFollow({
    title: 'Port de Lorme : un accord met fin au blocage',
    thread: [
      aFollowStep('2026-12-17', {
        title: 'Port de Lorme : un accord met fin au blocage',
        articles: ['La Dune', 'Octet', 'Le Marais'].map(accepts),
        sentences: [
          { text: 'Les dockers ont signé un accord.', kind: 'fact', sources: [1, 2] },
          {
            text: 'Selon La Dune, 11 terminaux ; selon Le Marais, 7.',
            kind: 'disagreement',
            sources: [1, 3],
          },
        ],
      }),
      aFollowStep('2026-12-16', { title: 'À Lorme, les dockers bloquent neuf terminaux' }),
      aFollowStep('2026-12-15', {
        title: 'Les dockers de Lorme votent la grève',
        articles: [accepts('Le Marais')],
        sentences: [{ text: 'Les dockers ont voté la grève.', kind: 'fact', sources: [1] }],
      }),
    ],
  });

  test('A thread of three mornings is read offline', async () => {
    await showEdition([], { now: ON_17, initialUrl: `/follows/${lorme.id}`, follows: [lorme] });

    expect(textsOf('thread-screen')).toEqual([
      'Port de Lorme : un accord met fin au blocage',
      'Suivie depuis le 15 décembre',
      'Jeudi 17 décembre',
      'Port de Lorme : un accord met fin au blocage',
      'Les dockers ont signé un accord.',
      'La Dune',
      'Octet',
      'Les médias ne disent pas la même chose',
      'Selon La Dune, 11 terminaux ; selon Le Marais, 7.',
      'La Dune',
      'Le Marais',
      'Mercredi 16 décembre',
      'À Lorme, les dockers bloquent neuf terminaux',
      "Le conseil d'Arvenel a voté le budget.",
      'Octet',
      'La Dune',
      'Le vote a duré trois semaines.',
      'La Dune',
      'Mardi 15 décembre',
      'Les dockers de Lorme votent la grève',
      'Les dockers ont voté la grève.',
      'Le Marais',
      "Textes rédigés par l'IA à partir des médias cités.",
      'Ne plus suivre',
      "S'arrête seule après 14 jours sans nouveauté.",
    ]);

    const first = within(top().getAllByTestId('thread-step')[2]!);
    await press(first.getByRole('link', { name: /^Le Marais/ }));
    expect(openURL().mock.calls).toEqual([['https://lemarais.example.com/a']]);
  });

  test('A follow deleted meanwhile says so', async () => {
    const gone = aFollow({ stopped_at: '2026-11-16T06:00:00Z', stopped_by: 'user' });
    const server = new FollowServer({ follows: [gone] });
    const app = await showEdition(server.options().editions ?? [], {
      ...server.options(),
      initialUrl: `/follows/${gone.id}`,
    });
    expect(top().getByText('Arrêtée · effacée le 16 décembre')).toBeVisible();

    server.follows.splice(0);
    await sync(app);

    expect(top().getByText("Cette nouvelle suivie n'est plus disponible.")).toBeVisible();
  });

  test('A follow not yet sent shows its first step', async () => {
    const server = new FollowServer({ down: true });
    await showEdition(server.options().editions ?? [], server.options());
    await press(story('Corval'));
    await pressAndWait(control('Suivre'));
    await act(async () => router.navigate('/follows'));

    await press(top().getByRole('button', { name: /^Corval, / }));

    expect(textsOf('thread-screen')).toEqual([
      'Corval',
      'Suivie depuis le 16 décembre',
      'Mercredi 16 décembre',
      'Corval',
      'Phrase de Corval.',
      'Octet',
      "Textes rédigés par l'IA à partir des médias cités.",
      'Ne plus suivre',
      "S'arrête seule après 14 jours sans nouveauté.",
    ]);
  });
});

describe('« Ne plus suivre » stops at once, and the follow can be taken up again', () => {
  test('A follow stopped is taken up again from its thread', async () => {
    const quiet = followOf('2026-12-12', 1, {
      stopped_at: '2026-12-15T04:30:00Z',
      stopped_by: 'quiet',
      quiet_mornings: 14,
    });
    const server = new FollowServer({ follows: [quiet] });
    const app = await showEdition(server.options().editions ?? [], {
      ...server.options(),
      initialUrl: `/follows/${quiet.id}`,
    });
    expect(top().getByText('Tu peux la reprendre pendant 30 jours.')).toBeVisible();

    await pressAndWait(top().getByRole('button', { name: /^Suivre de nouveau, / }));

    expect(app.writes.requests.map(({ method, path, body }) => [method, path, body])).toEqual([
      ['PATCH', `/api/follows/${quiet.id}`, { stopped: false }],
    ]);
    expect(top().getByRole('button', { name: /^Ne plus suivre, / })).toBeVisible();
    expect(
      jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.map(([text]) => text),
    ).toContain('Suivie depuis le 12 décembre');
    await act(async () => router.navigate('/follows'));
    // In « Suivies » now, and « Arrêtées » is gone.
    expect(textsOf('follows-screen')).toEqual([
      '1 sur 10 au plus. Pas de notification.',
      'Suivies',
      quiet.title,
      'Rien de nouveau depuis le 12 décembre',
    ]);
  });

  test('stopped from its thread while it is sent, the follow of the other iPhone is too', async () => {
    const server = new FollowServer();
    const app = await showFollowing(server);
    await press(story('Corval'));
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await pressAndWait(control('Suivre'));
    await act(async () => router.navigate('/follows'));
    await press(top().getByRole('button', { name: /^Corval, / }));
    await pressAndWait(top().getByRole('button', { name: /^Ne plus suivre, / }));
    expect(top().getByRole('button', { name: /^Suivre de nouveau, / })).toBeVisible();

    const other = followOf(DAY, 2);
    server.follows.push(other);
    held.release(writeAnswers.ok(followHeadOf(other)));
    await settle();
    await settle();

    expect(followsSent(app).map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /api/follows',
      `PATCH /api/follows/${other.id}`,
    ]);
    expect(other.stopped_by).toBe('user');
  });

  test('taking one up again at ten says the limit, and sends nothing', async () => {
    const ten = Array.from({ length: 10 }, (_, i) => followOf('2026-12-12', i + 1));
    const quiet = followOf('2026-12-11', 1, {
      stopped_at: '2026-12-15T04:30:00Z',
      stopped_by: 'quiet',
    });
    const server = new FollowServer({ follows: [...ten, quiet] });
    const app = await showEdition(server.options().editions ?? [], {
      ...server.options(),
      initialUrl: `/follows/${quiet.id}`,
    });

    await pressAndWait(top().getByRole('button', { name: /^Suivre de nouveau, / }));

    expect(
      top().getByText('Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci.'),
    ).toBeVisible();
    expect(app.writes.requests).toEqual([]);
    expect(
      jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.map(([text]) => text),
    ).toContain('Tu suis déjà 10\u00a0nouvelles. Arrête-en une pour suivre celle-ci.');
  });
});
