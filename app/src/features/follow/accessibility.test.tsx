// Following is usable with VoiceOver and at any text size (follow-screens, news-follow design D14):
// the focus after each gesture, the labels and the height of every control. On the app's real
// routes, a real copy and a real queue; every title is fictitious.
import { act } from 'expo-router/testing-library';
import { router } from 'expo-router';

import { anEdition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { goBack, press, settle, styleOf, topTitle } from '@/testing/renderApp';
import { symbolsOf } from '@/ui/__fixtures__/state';
import tokens from '@/ui/theme/tokens.json';

import {
  aStory,
  DAY,
  focused,
  setFontScale,
  story,
  today,
  top,
} from '@/features/edition/__fixtures__/edition';
import { control } from '@/features/edition/__fixtures__/keep';

import {
  anEvent,
  followOf,
  FollowServer,
  pressAndWait,
  showFollowing,
  sync,
} from './__fixtures__/follow';

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const tall = (node: Parameters<typeof styleOf>[0]) =>
  Number(styleOf(node).minHeight) >= tokens.sizes.target;

describe('Following is usable with VoiceOver and at any text size', () => {
  test('The focus follows the gesture', async () => {
    const app = await showFollowing(new FollowServer());
    await press(story('Lorme'));
    await settle();
    const button = control('Suivre');
    focused();

    await pressAndWait(control('Suivre'));
    // VoiceOver is not moved: what it is on reads what it has become.
    expect(control('Suivie')).toBe(button);
    expect(focused()).toEqual([]);
    await goBack();
    expect(story('Lorme').props.accessibilityLabel).toMatch(/, suivie$/);
    await press(story('Lorme'));
    await settle();
    const done = control('Suivie');
    focused();

    await pressAndWait(control('Suivie'));
    expect(control('Suivre')).toBe(done);
    expect(focused()).toEqual([]);
    await goBack();
    expect(story('Lorme').props.accessibilityLabel).not.toMatch(/suivie/);

    // A refresh brings what the other iPhone did: it takes no focus.
    app.server.follows.kept?.push(followOf(DAY, 2));
    await sync(app);
    expect(focused()).toEqual([]);
  });

  test('the titles of « Tu suis », of the list and of its parts are headers', async () => {
    const step = aStory('Lorme, la suite', {
      follow: { id: '01JFOLLOW00000000000000001', since: '2026-12-14', previous: null },
    });
    const server = new FollowServer({
      editions: [anEdition(DAY, { followed: [step], general: [anEvent('Corval')] })],
      follows: [
        followOf(DAY, 1),
        followOf('2026-12-10', 1, { stopped_at: '2026-12-15T05:00:00Z', stopped_by: 'user' }),
      ],
    });
    await showFollowing(server);
    expect(today().getByRole('header', { name: 'Tu suis' })).toBeVisible();

    await press(today().getByRole('button', { name: 'Nouvelles suivies · 1' }));

    // The large title of the native bar, which VoiceOver reads as a header.
    expect(topTitle('today')).toBe('Nouvelles suivies');
    expect(top().getByRole('header', { name: 'Suivies' })).toBeVisible();
    expect(top().getByRole('header', { name: 'Arrêtées' })).toBeVisible();
  });

  test.each([
    ['a standard', 1],
    ['the largest', 3.1],
  ])('Every control to follow is tall enough, at %s text size', async (_size, fontScale) => {
    const long = 'Lorme : '.padEnd(280, 'un titre très long ').trim();
    const step = aStory(long, {
      follow: {
        id: '01JFOLLOW00000000000000001',
        since: '2026-12-14',
        previous: { date: '2026-12-15', title: 'Lorme, la veille' },
      },
    });
    const edition = anEdition(DAY, {
      followed: [step],
      general: [anEvent('Corval'), anEvent('Valbrune')],
    });
    const server = new FollowServer({
      editions: [edition],
      follows: [
        followOf(DAY, 2, { title: long }),
        followOf('2026-12-10', 1, { stopped_at: '2026-12-15T05:00:00Z', stopped_by: 'user' }),
        followOf('2026-12-09', 1),
      ],
    });
    await showFollowing(server);
    await setFontScale(fontScale);
    const line = today().getByRole('button', { name: 'Nouvelles suivies · 2' });
    expect(tall(line)).toBe(true);
    // At the largest size, a title is whole.
    expect(
      today()
        .getAllByTestId('edition-story-title')
        .map((title) => title.props.numberOfLines),
    ).toEqual(fontScale > 1.5 ? [undefined, undefined, undefined] : [3, 3, 3]);
    for (const title of [long, 'Corval', 'Valbrune']) {
      await press(story(title));
      for (const name of ['Suivre', 'Suivie', 'Voir le fil']) {
        for (const node of top().queryAllByRole('button', { name: new RegExp(`^${name}, `) })) {
          expect(tall(node)).toBe(true);
        }
      }
      if (title === long) {
        expect(control('Voir le fil').props.accessibilityLabel).toBe(`Voir le fil, ${long}`);
      }
      await goBack();
    }

    await act(async () => router.navigate('/follows'));
    const rows = top().getAllByTestId('follow-row');
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      // At the largest size, its title has the whole line.
      expect(symbolsOf(row)).toEqual(fontScale > 1.5 ? [] : ['chevron.right']);
      expect(row.props.accessibilityRole).toBe('button');
      expect(tall(row)).toBe(true);
    }
    expect(String(rows[0]?.props.accessibilityLabel).startsWith(long)).toBe(true);
    expect(
      top()
        .getAllByText(long)
        .map((title) => title.props.numberOfLines),
    ).toEqual([undefined]);
  });
});
