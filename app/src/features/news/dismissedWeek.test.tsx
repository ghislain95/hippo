// The page « Ta veille » lists the dismissed events of the last seven days (news-choices-screen,
// dismiss-learns design D8, RG-133): read from the copy and the queue, offline too, each put back
// through the queue. On the app's real routes and a real copy; every title is fictitious.
import { within } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { anEdition, type Edition } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { aStory, hasDot, stories, storyTitles } from '@/features/edition/__fixtures__/edition';
import { goBack, press, settle, styleOf, textOf, type App } from '@/testing/renderApp';
import tokens from '@/ui/theme/tokens.json';

import { aChoices, aTopic } from './__fixtures__/builders';
import { groupUnder, openNews, page, setFontScale } from './__fixtures__/page';

afterEach(async () => {
  await setFontScale(1);
  jest.restoreAllMocks();
  await tearDown();
});

const TITLE = 'Écartés ces 7\u00a0jours';

/** The edition of `date`, its events of these ids dismissed on the server. */
function withDismissed(date: string, edition: Partial<Edition>, dismissed: number[]): Edition {
  const made = anEdition(date, edition);
  return {
    ...made,
    story_states: made.story_states.map((state) =>
      dismissed.includes(state.id) ? { ...state, read: true, dismissed: true } : state,
    ),
  };
}

const SIXTEEN = withDismissed('2026-12-16', { general: [aStory('Port de Lorme', { id: 1 })] }, [1]);
const SEVENTEEN = withDismissed(
  '2026-12-17',
  {
    general: [aStory('Arvenel', { id: 1 }), aStory('Corval', { id: 2 })],
    tech: [aStory('Brumal 5.0', { id: 3, topic: 'Java et JVM' })],
  },
  [2],
);

/** « Ta veille » opened on 17 December, these editions in the copy. */
function openWith(editions: Edition[], { offline = false } = {}): Promise<App> {
  return openNews(aChoices({ topics: [aTopic(7, 'Java et JVM')] }), {
    editions,
    prepare: (news) => {
      news.networkOff = offline;
    },
    writes: (writes) => {
      writes.networkOff = offline;
    },
  });
}

const dismissedRows = () =>
  page()
    .queryAllByTestId('dismissed-week-story')
    .map((row) => String(within(row).getByTestId('dismissed-week-text').props.accessibilityLabel));

describe('The page Ta veille lists the dismissed events of the last seven days', () => {
  test('The dismissed events of the week are listed', async () => {
    const app = await openWith([SIXTEEN, SEVENTEEN], { offline: true });
    // Dismissed here without network: in the queue only.
    await app.engine.markStory(
      { date: '2026-12-17', madeAt: SEVENTEEN.made_at, storyId: 3 },
      { dismissed: true, read: true },
    );
    await settle();

    expect(page().getByText('Hors ligne')).toBeVisible();
    expect(dismissedRows()).toEqual([
      'Corval, Actualités',
      'Brumal 5.0, Java et JVM',
      'Port de Lorme, Actualités',
    ]);
    for (const title of ['Corval', 'Brumal 5.0', 'Port de Lorme']) {
      expect(page().getByRole('button', { name: `Remettre, ${title}` })).toBeVisible();
    }
  });

  test('An event is put back from the page', async () => {
    const app = await openWith([SEVENTEEN], { offline: true });
    expect(groupUnder(TITLE.replaceAll('\u00a0', ' '))).toContain('Corval');

    const announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await press(page().getByRole('button', { name: 'Remettre, Corval' }));
    await settle();

    expect(announced).toHaveBeenCalledWith('Remis\u00a0: Corval.');
    expect(
      (await app.marks.all()).map(({ storyId, field, value }) => ({ storyId, field, value })),
    ).toEqual([{ storyId: 2, field: 'dismissed', value: false }]);
    expect(page().queryByText(TITLE)).toBeNull();
    await goBack();
    expect(storyTitles()).toEqual(['Arvenel', 'Corval', 'Brumal 5.0']);
    expect(hasDot('Corval')).toBe(false);
  });

  test('Without a dismissed event the section is absent', async () => {
    await openWith([anEdition('2026-12-17', { general: stories(2) })]);

    expect(page().getByText('Ce que tu suis')).toBeVisible();
    expect(page().queryByText(TITLE)).toBeNull();
  });

  test('The dismissed events are usable with VoiceOver', async () => {
    await openWith([SEVENTEEN]);

    const [row] = page().getAllByTestId('dismissed-week-story');
    const text = within(row!).getByTestId('dismissed-week-text');
    expect(text.props.accessible).toBe(true);
    expect(text.props.accessibilityLabel).toBe('Corval, Actualités');
    expect(within(row!).getByRole('button').props.accessibilityLabel).toBe('Remettre, Corval');
    expect(textOf(page().getByRole('header', { name: TITLE }))).toBe(TITLE);
  });

  test.each([
    ['the largest standard text size', 1.353, 'row', 1],
    ['the first accessibility one', 1.786, 'column', undefined],
    ['the largest accessibility one', 3.571, 'column', undefined],
  ])(
    'the title of a dismissed event has room for its words, at %s',
    async (_what, scale, direction, flex) => {
      await openWith([SEVENTEEN]);
      await setFontScale(scale);

      const [row] = page().getAllByTestId('dismissed-week-story');
      // « Remettre » is under the texts, which have the whole line.
      expect(styleOf(row!).flexDirection).toBe(direction);
      // In a column, it would leave them without a height.
      expect(styleOf(within(row!).getByTestId('dismissed-week-text')).flex).toBe(flex);
      const putBack = within(row!).getByRole('button', { name: 'Remettre, Corval' });
      expect(Number(styleOf(putBack).minHeight)).toBeGreaterThanOrEqual(tokens.sizes.target);
    },
  );

  test('an event of « Tu suis » is told by its section', async () => {
    const step = aStory('Port de Lorme : un accord', {
      id: 1,
      follow: { id: '01JFOLLOW00000000000000001', since: '2026-12-14', previous: null },
    });
    await openWith([withDismissed('2026-12-17', { followed: [step] }, [1])]);

    expect(dismissedRows()).toEqual(['Port de Lorme : un accord, Tu suis']);
  });
});
