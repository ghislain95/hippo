// Following an event from its screen (follow-screens, news-follow design D14, news-cards design D7): the
// gesture in its bar, what its card says after it, or when it cannot follow, and the stop. On the app's real
// routes, a real copy and a real queue; every title is fictitious.
import { router } from 'expo-router';
import { act, within } from 'expo-router/testing-library';

import { AccessibilityInfo } from 'react-native';

import { anEdition, followHeadOf } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import { alertsShown, goBack, press, settle } from '@/testing/renderApp';

import {
  DAY,
  setFontScale,
  showEdition,
  story,
  toastText,
  today,
  top,
} from '@/features/edition/__fixtures__/edition';
import { control, offers, refuses } from '@/features/edition/__fixtures__/keep';

import {
  anEditionToFollow,
  anEvent,
  followOf,
  FollowServer,
  followsSent,
  pressAndWait,
  showFollowing,
  shows,
  sync,
} from './__fixtures__/follow';

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const HERE = 'Sur cet iPhone. Partira au retour du réseau.';
const LIMIT = 'Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci.';
/** What VoiceOver was told to say, its no-break spaces plain. */
const announced = () =>
  jest
    .mocked(AccessibilityInfo.announceForAccessibility)
    .mock.calls.map(([text]) => text.replaceAll('\u00a0', ' '));
const NEXT = 'Dès la prochaine édition';
const EDITION = anEditionToFollow();
const creationOf = (position: number, section = 'general') => ({
  id: expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{26}$/),
  date: DAY,
  made_at: EDITION.made_at,
  section,
  position,
});

describe('An event is followed from its screen', () => {
  test('An event is followed in one gesture', async () => {
    const app = await showFollowing(new FollowServer());
    await press(story('Corval'));
    // Said to VoiceOver alone: the card says nothing of an event nobody follows.
    expect(control('Suivre').props.accessibilityHint).toBe(
      'La suite, les matins où il y a du nouveau.',
    );
    expect(top().queryByTestId('follow-box')).toBeNull();

    await pressAndWait(control('Suivre'));

    expect(followsSent(app)).toEqual([
      { method: 'POST', path: '/api/follows', body: creationOf(2) },
    ]);
    expect([shows('Suivie'), shows(NEXT), offers('Suivie')]).toEqual([true, true, true]);
    expect(offers('Suivre')).toBe(false);
  });

  test('An event is followed without network', async () => {
    const server = new FollowServer({ down: true });
    const first = await showFollowing(server);
    await press(story('Lorme'));
    await pressAndWait(control('Suivre'));
    expect([shows('Suivie'), shows(HERE)]).toEqual([true, true]);

    const app = await showFollowing(server, { content: undefined, relaunch: first });
    // Read since its screen was opened.
    expect(story('Lorme').props.accessibilityLabel).toMatch(/, suivie$/);
    await press(story('Lorme'));
    expect([shows('Suivie'), shows(HERE)]).toEqual([true, true]);
    await server.up(app);

    expect(followsSent(app)).toEqual([
      { method: 'POST', path: '/api/follows', body: creationOf(1) },
    ]);
    expect([shows('Suivie'), shows(NEXT), shows(HERE)]).toEqual([true, true, false]);
  });

  test('An event of a previous morning is followed', async () => {
    const server = new FollowServer({
      editions: [anEditionToFollow(), anEditionToFollow('2026-12-15')],
    });
    const app = await showFollowing(server);
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
    await press(top().getByRole('button', { name: /^Valbrune, / }));

    await pressAndWait(control('Suivre'));

    expect(followsSent(app)[0]?.body).toMatchObject({ date: '2026-12-15', position: 3 });
    expect([shows('Suivie'), shows('Depuis le 15 décembre')]).toEqual([true, true]);
  });

  test('An event followed on the other iPhone is followed here', async () => {
    const server = new FollowServer({
      editions: [anEditionToFollow(), anEditionToFollow('2026-12-15')],
    });
    const app = await showFollowing(server);
    await press(today().getByRole('button', { name: 'Matins précédents' }));
    await press(top().getByRole('button', { name: /^Mardi 15 décembre/ }));
    const corval = () => top().getByRole('button', { name: /^Corval, / });
    expect(corval().props.accessibilityLabel).not.toMatch(/suivie/);

    server.follows.push(followOf('2026-12-15', 2, { quiet_mornings: 1 }));
    await sync(app);

    expect(corval().props.accessibilityLabel).toMatch(/, suivie, non lue$/);
    expect(shows('Suivie')).toBe(true);
    await press(corval());
    expect([shows('Depuis le 15 décembre'), offers('Suivie')]).toEqual([true, true]);
  });
});

describe('« Suivre » says when it cannot follow', () => {
  test('An event of media that refuse the AI cannot be followed', async () => {
    const edition = anEditionToFollow(DAY, {
      general: [anEvent('Lorme', 'Octet', 'La Dune')],
    });
    edition.general[0]!.articles = [refuses('Octet'), refuses('La Dune')];
    const app = await showFollowing(new FollowServer({ editions: [edition] }));
    const refused = "Pas de suivi possible : ses médias refusent l'IA.";

    await press(story('Lorme'));
    await settle();
    expect(shows(refused)).toBe(true);
    expect(announced()).not.toContain(refused);
    await pressAndWait(control('Suivre'));

    expect(announced()).toContain(refused);
    expect(toastText()?.replaceAll('\u00a0', ' ')).toBe(refused);
    expect(await app.follows.all()).toEqual([]);
    expect(followsSent(app)).toEqual([]);
  });

  test('Ten follows leave no room', async () => {
    const nine = Array.from({ length: 9 }, (_, i) => followOf('2026-12-12', i + 1));
    const server = new FollowServer({ follows: nine });
    const app = await showFollowing(server);
    app.writes.networkOff = true;
    await press(story('Lorme'));
    await pressAndWait(control('Suivre'));
    await goBack();
    await press(story('Corval'));
    await settle();
    // Said once it is met, not before.
    expect(shows(LIMIT)).toBe(false);

    await pressAndWait(control('Suivre'));
    expect(within(top().getByTestId('follow-box')).getByText(LIMIT)).toBeVisible();
    expect(announced()).toContain(LIMIT);
    await press(control('Voir les nouvelles suivies'));
    expect(app.pathname()).toBe('/follows');

    // Nothing was kept for « Corval »: with the network back, only « Lorme » leaves.
    expect((await app.follows.all()).map(({ kind }) => kind)).toEqual(['follow']);
    await server.up(app);
    expect(followsSent(app).map(({ method, body }) => [method, body])).toEqual([
      ['POST', creationOf(1)],
    ]);
  });

  test('the limit is said as long as it holds', async () => {
    const nine = Array.from({ length: 10 }, (_, i) => followOf('2026-12-12', i + 1));
    const server = new FollowServer({ follows: nine });
    const app = await showFollowing(server);
    await press(story('Corval'));
    await pressAndWait(control('Suivre'));
    expect(shows(LIMIT)).toBe(true);

    // The other iPhone stops one.
    server.follows[0]!.stopped_at = '2026-12-16T06:40:00Z';
    server.follows[0]!.stopped_by = 'user';
    await sync(app);

    expect(shows(LIMIT)).toBe(false);
    expect(offers('Suivre')).toBe(true);
  });

  test('A server without follows offers nothing to follow', async () => {
    const { followed: _, ...older } = anEdition(DAY, { general: [anEvent('Lorme')] });
    await showEdition([older as typeof EDITION]);

    await press(story('Lorme'));

    expect(offers('Suivre')).toBe(false);
    expect(offers('Garder')).toBe(true);
  });
});

describe('« Suivie » stops at once, and the follow can be taken up again', () => {
  test('A follow is stopped from its event', async () => {
    const lorme = followOf(DAY, 1);
    const server = new FollowServer({ follows: [lorme], down: true });
    const app = await showFollowing(server);
    await press(story('Lorme'));
    expect(offers('Suivie')).toBe(true);

    await pressAndWait(control('Suivie'));
    expect(alertsShown()).toEqual([]);
    expect(offers('Suivre')).toBe(true);
    await server.up(app);

    expect(followsSent(app)).toEqual([
      { method: 'PATCH', path: `/api/follows/${lorme.id}`, body: { stopped: true } },
    ]);
    expect(lorme.stopped_by).toBe('user');
    expect(offers('Suivre')).toBe(true);
    await act(async () => router.navigate('/follows'));
    expect(top().getByRole('header', { name: 'Arrêtées' })).toBeVisible();
    expect(
      top().getByRole('button', { name: /^Suivie 1 du 2026-12-16, Arrêtée le 16 décembre/ }),
    ).toBeVisible();
  });

  test('stopped while it is sent, the follow of the other iPhone is too', async () => {
    const server = new FollowServer();
    const app = await showFollowing(server);
    await press(story('Corval'));
    const held = app.writes.hold();
    app.writes.answer(held.answer);
    await pressAndWait(control('Suivre'));
    await pressAndWait(control('Suivie'));
    // At once, without waiting for the answer.
    expect(offers('Suivre')).toBe(true);

    const other = followOf(DAY, 2);
    server.follows.push(other);
    held.release(writeAnswers.ok(followHeadOf(other)));
    await settle();
    await settle();

    expect(followsSent(app).slice(1)).toEqual([
      { method: 'PATCH', path: `/api/follows/${other.id}`, body: { stopped: true } },
    ]);
    expect(offers('Suivre')).toBe(true);
  });

  test('a next step whose followed event the copy does not hold: « Suivie », then « Suivre »', async () => {
    const id = '01JFOLLOW00000000000000007';
    const step = anEvent('Lorme, la suite');
    step.follow = { id, since: '2026-12-14', previous: null };
    const server = new FollowServer({
      editions: [anEditionToFollow(DAY, { followed: [step] })],
      down: true,
    });
    const app = await showFollowing(server);
    await press(story('Lorme, la suite'));
    expect(shows('Depuis le 14 décembre')).toBe(true);

    await pressAndWait(control('Suivie'));
    expect(offers('Suivre')).toBe(true);
    await pressAndWait(control('Suivre'));
    expect([offers('Suivie'), shows('Depuis le 14 décembre')]).toEqual([true, true]);

    expect((await app.follows.all()).map(({ kind, followId }) => [kind, followId])).toEqual([
      ['stop', id],
      ['resume', id],
    ]);
  });

  test('A follow followed, stopped and taken up again offline is sent in order', async () => {
    const server = new FollowServer({ down: true });
    const app = await showFollowing(server);
    await press(story('Lorme'));

    await pressAndWait(control('Suivre'));
    await pressAndWait(control('Suivie'));
    await pressAndWait(control('Suivre'));
    await server.up(app);

    const sent = followsSent(app);
    const id = (sent[0]?.body as { id: string }).id;
    expect(sent).toEqual([
      { method: 'POST', path: '/api/follows', body: creationOf(1) },
      { method: 'PATCH', path: `/api/follows/${id}`, body: { stopped: true } },
      { method: 'PATCH', path: `/api/follows/${id}`, body: { stopped: false } },
    ]);
    expect(server.follows.map(({ stopped_at }) => stopped_at)).toEqual([null]);
    expect(offers('Suivie')).toBe(true);
  });

  test('a follow refused at the replay is said once, and the event offers « Suivre » again', async () => {
    const ten = Array.from({ length: 10 }, (_, i) => followOf('2026-12-12', i + 1));
    const server = new FollowServer({ down: true });
    const app = await showFollowing(server);
    await press(story('Lorme'));
    await pressAndWait(control('Suivre'));
    // Meanwhile, the other iPhone made the tenth.
    server.follows.push(...ten);

    await server.up(app);
    await sync(app);

    expect(alertsShown().map(({ message }) => message?.replaceAll('\u00a0', ' '))).toEqual([
      "Une nouvelle n'a pas été suivie : tu en suis déjà 10.",
    ]);
    expect(offers('Suivre')).toBe(true);
  });
});
