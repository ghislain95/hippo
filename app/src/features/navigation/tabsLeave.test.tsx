// Where the tab bar leaves its place (floating-bars, glass-bars design D1), on the app's real routes:
// a fiche, the review, an event. Each value given to the native tabs is kept, not the last one only: a
// bar shown for one drawing would be seen coming and going.
import { router } from 'expo-router';
import { act, screen } from 'expo-router/testing-library';
import { AccessibilityInfo, Animated } from 'react-native';

import { DAY, showEdition, stories, story } from '@/features/edition/__fixtures__/edition';
import { anAnalysedItem, genericExample, openFiche } from '@/features/fiche/__fixtures__/fiche';
import { copyWithBlock, itemCard, showReview } from '@/features/review/__fixtures__/review';
import { anItem, type Item } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { writeAnswers } from '@/testing/fakeWrites';
import {
  callOffReturn,
  chooseFromMenu,
  coveredScreen,
  endOpening,
  endReturn,
  followLink,
  goBack,
  inTab,
  press,
  pressTab,
  renderApp,
  settle,
  shownTab,
  startReturn,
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

/** The movement of the fiche: iOS writes it, which jest cannot do. */
const mockMovement = {
  /** How far it has gone, from 0 to 1. */
  progress: new Animated.Value(0),
  /** 1 as the fiche comes or is covered, 0 as it leaves for good or is found again. */
  goingForward: new Animated.Value(1),
};
const moveTo = (gone: number) => act(async () => mockMovement.progress.setValue(gone));
const goForward = (forward: 0 | 1) => act(async () => mockMovement.goingForward.setValue(forward));
jest.mock('@/ui/motion/useTransitionValues', () => ({ useTransitionValues: () => mockMovement }));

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
  mockMovement.progress.setValue(0);
  mockMovement.goingForward.setValue(1);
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

  test('The tabs leave on « Plonger »', async () => {
    const items = Array.from({ length: 5 }, (_, n) => aFiche({ title: `Élément ${n + 1}` }));
    const app = await renderApp({ ...accepted, content: { items } });
    await pressTab('library');
    hiddenSince();

    await act(async () => router.push('/dive'));
    await settle();
    expect([app.pathname(), tabsHidden()]).toEqual(['/dive', true]);
    await press(inTab('library').getByRole('button', { name: /^Tout voir, / }));
    await settle();
    expect([app.pathname(), tabsHidden()]).toEqual(['/list', false]);
    await goBack();
    expect([app.pathname(), tabsHidden()]).toEqual(['/dive', true]);
    await goBack();
    expect([app.pathname(), tabsHidden()]).toEqual(['/library', false]);
    // Once each time.
    expect(hiddenSince()).toEqual([true, false, true, false]);
  });

  test('they leave whatever « Plonger » shows, a library without any fiche included', async () => {
    await renderApp({ ...accepted, initialUrl: '/dive', content: { items: [] } });
    await settle();
    expect(tabsHidden()).toBe(true);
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

  describe('as a fiche closes', () => {
    /** Aujourd'hui, then the fiche that grew from the card of the first item. */
    const grow = async (...items: Item[]) => {
      const app = await renderApp({ ...accepted, content: { items } });
      const name = new RegExp(`^${items[0]!.title}, `);
      await press(inTab('today').getByRole('button', { name }));
      await settle();
      await endOpening();
      expect(tabsHidden()).toBe(true);
      hiddenSince();
      return app;
    };
    const cameBack = () => hiddenSince().includes(false);
    const startClosing = async () => {
      await startReturn();
      await goForward(0);
    };

    test('The tabs come back as a fiche goes into its card', async () => {
      const item = aFiche();
      const app = await grow(item);

      await startClosing();
      await moveTo(0.5);
      await callOffReturn();
      await moveTo(0);
      expect(cameBack()).toBe(false);

      await startClosing();
      await moveTo(0.5);
      expect(tabsHidden()).toBe(true);
      await moveTo(0.95);
      expect([app.pathname(), tabsHidden()]).toEqual([`/item/${item.id}`, false]);
      hiddenSince();

      await endReturn();
      expect([app.pathname(), tabsHidden()]).toEqual(['/', false]);
      // They came once.
      expect(hiddenSince()).not.toContain(true);
    });

    test('they leave again when the finger comes back from the far side', async () => {
      await grow(aFiche());
      await startClosing();
      await moveTo(0.95);
      expect(tabsHidden()).toBe(false);

      await callOffReturn();
      expect(tabsHidden()).toBe(true);
      // What is left of the movement is not a closing.
      await moveTo(0.92);
      expect(tabsHidden()).toBe(true);
    });

    test('A fiche closed over a screen without tabs does not bring them back', async () => {
      const item = aFiche();
      const app = await showReview(aReview({ items: [item] }), {
        content: copyWithBlock({ items: [item] }),
      });
      await press(itemCard()!);
      await settle();
      await endOpening();
      hiddenSince();

      await startClosing();
      await moveTo(1);
      await endReturn();

      expect([app.pathname(), tabsHidden()]).toEqual(['/review', true]);
      expect(cameBack()).toBe(false);
    });

    test('A fiche closed over « Plonger » does not bring the tabs back', async () => {
      const app = await renderApp({
        ...accepted,
        initialUrl: '/dive',
        content: { items: [aFiche()] },
      });
      await press(inTab('library').getByRole('button', { name: /^Conférence Go, / }));
      await settle();
      await endOpening();
      hiddenSince();

      await startClosing();
      await moveTo(0.95);
      expect(tabsHidden()).toBe(true);
      await endReturn();

      expect([app.pathname(), tabsHidden()]).toEqual(['/dive', true]);
      expect(cameBack()).toBe(false);
    });

    test('a fiche opened by a push gives them back at its end', async () => {
      await openFiche([aFiche()], accepted);
      hiddenSince();

      await startClosing();
      await moveTo(1);
      expect(cameBack()).toBe(false);
      await endReturn();

      expect(tabsHidden()).toBe(false);
    });

    test('What covers a whole fiche does not bring the tabs back', async () => {
      const item = aFiche();
      const app = await grow(item);

      // « Pas à pas » or an image: no route, so for the app the fiche never stops being shown.
      const { top } = coveredScreen();
      await act(async () => top.props.onWillDisappear({ nativeEvent: {} }));
      await moveTo(1);
      expect(tabsHidden()).toBe(true);
      await goForward(0);
      await act(async () => top.props.onWillAppear({ nativeEvent: {} }));
      await moveTo(1);
      expect(cameBack()).toBe(false);

      // It still closes as any other.
      await startReturn();
      await moveTo(1);
      expect([app.pathname(), tabsHidden()]).toEqual([`/item/${item.id}`, false]);
    });

    test('a fiche opened from one that grew keeps them away', async () => {
      const other = aFiche({ title: 'Kafka' });
      const link = { item_id: other.id, relation: 'completed_by', adds: 'La suite.' } as const;
      const helm = aFiche({ title: 'Helm', related: [link] });
      const app = await grow(helm, other);

      await press(screen.getByRole('button', { name: /^Complétée par Kafka/ }));
      // The first one leaves its place to the other: for iOS, the same movement as a closing.
      const { below } = coveredScreen();
      await act(async () => below.props.onWillDisappear({ nativeEvent: {} }));
      await moveTo(1);
      await endOpening();
      await goBack();

      expect(app.pathname()).toBe(`/item/${helm.id}`);
      expect(tabsHidden()).toBe(true);
      expect(cameBack()).toBe(false);
    });
  });

  test('The tabs come back as the cards of an edition close', async () => {
    const app = await showEdition({ general: stories(2) });
    await press(story('Actualité 1'));
    await settle();
    await endOpening();
    expect(tabsHidden()).toBe(true);
    hiddenSince();

    await startReturn();
    await goForward(0);
    await moveTo(0.5);
    await callOffReturn();
    await moveTo(0);
    expect(hiddenSince()).not.toContain(false);

    await startReturn();
    await moveTo(0.95);
    expect([app.pathname(), tabsHidden()]).toEqual([`/editions/${DAY}/1`, false]);
    hiddenSince();
    await endReturn();
    expect([app.pathname(), tabsHidden()]).toEqual(['/', false]);
    expect(hiddenSince()).not.toContain(true);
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
