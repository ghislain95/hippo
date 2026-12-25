// Where the tab bar leaves its place (floating-bars, glass-bars design D1), on the app's real routes:
// a fiche, the review, an event. Each value given to the native tabs is kept, not the last one only: a
// bar shown for one drawing would be seen coming and going.
import { router } from 'expo-router';
import { act, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { showEdition, stories, story } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { copyWithBlock } from '@/features/review/__fixtures__/review';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  chooseFromMenu,
  followLink,
  goBack,
  inTab,
  press,
  pressTab,
  settle,
  shownTab,
  tabsHidden,
  type AppOptions,
} from '@/testing/renderApp';
import { aReview } from '@/testing/review';
import type * as NativeTabsModule from 'expo-router/native-tabs';

type NativeTabsProps = NativeTabsModule.NativeTabsProps;

/** What the tabs were given at each drawing. */
const mockGiven: Pick<NativeTabsProps, 'hidden' | 'disableHiddenAnimation'>[] = [];

jest.mock('expo-router/native-tabs', () => {
  const actual = jest.requireActual<typeof NativeTabsModule>('expo-router/native-tabs');
  const { createElement: h } = jest.requireActual<typeof import('react')>('react');
  const NativeTabs = (props: NativeTabsProps) => {
    mockGiven.push(props);
    return h(actual.NativeTabs, props);
  };
  return { ...actual, NativeTabs: Object.assign(NativeTabs, actual.NativeTabs) };
});

/** Each value of `hidden` since the last call, without the repeats. */
function hiddenSince(): unknown[] {
  const values = mockGiven.map(({ hidden }) => hidden);
  mockGiven.length = 0;
  return values.filter((value, index) => index === 0 || value !== values[index - 1]);
}

const accepted: Pick<AppOptions, 'writes'> = {
  writes: (writes) => {
    writes.fallback = () => writeAnswers.ok({});
  },
};

const aFiche = (overrides: Partial<Item> = {}) =>
  anAnalysedItem(genericExample(), { title: 'Conférence Go', ...overrides });

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
  mockGiven.length = 0;
});

afterEach(async () => {
  jest.restoreAllMocks();
  await tearDown();
});

describe('The tabs leave where one reads or sorts', () => {
  test('The tabs leave on a fiche and come back', async () => {
    await openFiche([aFiche()], accepted);
    expect(tabsHidden()).toBe(true);
    // Once: there until the fiche, then gone.
    expect(hiddenSince()).toEqual([false, true]);

    await goBack();

    expect(tabsHidden()).toBe(false);
    expect(hiddenSince()).toEqual([false]);
  });

  test('they leave whatever the fiche shows, an item that is gone included', async () => {
    await openFiche([aFiche()], accepted);
    await goBack();

    await act(async () => router.push({ pathname: '/item/[id]', params: { id: anItem().id } }));
    await settle();

    expect(screen.getByTestId('fiche-gone')).toBeVisible();
    expect(tabsHidden()).toBe(true);
  });

  test('The tabs leave on the review and on an event', async () => {
    const app = await showEdition(
      { general: stories(3) },
      {
        content: copyWithBlock({ lastReviewAt: '2026-12-04T07:12:00Z' }),
        writes: (writes) => {
          writes.fallback = ({ path }) =>
            writeAnswers.ok(path === '/api/review' ? aReview({ items: [anItem()] }) : {});
        },
      },
    );
    const today = () => inTab('today');
    expect(tabsHidden()).toBe(false);

    await press(today().getByRole('button', { name: /^Faire la revue/ }));
    await settle();
    expect([app.pathname(), tabsHidden()]).toEqual(['/review', true]);
    await goBack();
    expect([app.pathname(), tabsHidden()]).toEqual(['/', false]);

    await press(story('Actualité 2'));
    expect(app.pathname()).toMatch(/^\/editions\//);
    expect(tabsHidden()).toBe(true);
    await goBack();
    expect([app.pathname(), tabsHidden()]).toEqual(['/', false]);
  });

  test('A sheet over a fiche does not bring the tabs back', async () => {
    await openFiche([aFiche()], accepted);
    hiddenSince();

    await chooseFromMenu('Annoter');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeVisible();
    await press(screen.getByRole('button', { name: 'Annuler' }));
    await settle();

    expect(tabsHidden()).toBe(true);
    expect(hiddenSince().filter((hidden) => hidden !== true)).toEqual([]);
  });

  test('A fiche opened from a fiche keeps the tabs away', async () => {
    const other = aFiche({ title: 'Kafka' });
    const link = { item_id: other.id, relation: 'completed_by', adds: 'Donne la suite.' } as const;
    const helm = aFiche({ title: 'Helm', related: [link] });
    const app = await openFiche([helm, other], accepted);
    hiddenSince();

    await press(screen.getByRole('button', { name: /^Complétée par Kafka/ }));
    await settle();
    expect(app.pathname()).toBe(`/item/${other.id}`);
    await goBack();
    expect(app.pathname()).toBe(`/item/${helm.id}`);

    expect(tabsHidden()).toBe(true);
    expect(hiddenSince().filter((hidden) => hidden !== true)).toEqual([]);
  });

  test('The other tab keeps its own', async () => {
    const item = aFiche();
    const app = await openFiche([item], accepted);

    await followLink('/');
    expect([shownTab(), tabsHidden()]).toEqual(['today', false]);

    await pressTab('library');
    expect([shownTab(), tabsHidden()]).toEqual(['library', true]);
    expect(app.pathname()).toBe(`/item/${item.id}`);
  });

  test('Reduced motion takes the slide away', async () => {
    await openFiche([aFiche()], accepted);
    expect(mockGiven.at(-1)).toMatchObject({ hidden: true, disableHiddenAnimation: false });
    await tearDown();

    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await openFiche([aFiche()], accepted);
    expect(mockGiven.at(-1)).toMatchObject({ hidden: true, disableHiddenAnimation: true });
  });
});
