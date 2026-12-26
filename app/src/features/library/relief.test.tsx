// What a finger does to the relief of what it holds (ink-relief, touch-and-depth design D2), on the real
// engine of Reanimated. What is raised on the screens: `features/today/relief.test.tsx`.
import { screen, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';
// Before the cards: it replaces the native menus, which jest does not draw.
import { styleOf } from '@/testing/renderApp';

import { anItem } from '@/features/offline/__fixtures__/builders';
import { tearDown } from '@/features/offline/__fixtures__/harness';
import { DEFAULT_GESTURES } from '@/features/offline/useGestures';
import { BudgetAlert } from '@/features/settings/BudgetAlert';
import { ForgottenBlock } from '@/features/today/ForgottenBlock';
import { ItemCard } from '@/features/today/ItemCard';
import { ResumeCard } from '@/features/today/ResumeCard';
import { holdPress, takeByScroll, wait } from '@/testing/press';
import { layersOf, levelOf, raisedIn } from '@/testing/relief';
import { offsetOf, releaseSwipe, startSwipe, underSwipe } from '@/testing/swipe';

import { showEntries } from './__fixtures__/entries';
import { ItemRow } from './ItemRow';
import { CategoryTile } from './shelves/CategoryTile';
import { Shortcuts } from './shelves/Shortcuts';

jest.unmock('react-native-reanimated');

beforeEach(resetReducedMotion);

afterEach(async () => {
  jest.useRealTimers();
  await tearDown();
});

const nothing = () => undefined;
const COUNTS = { all: 3, toRead: 3, inProgress: 1, pinned: 0, unsorted: 2 };

/** One of each surface that is raised and pressed, of the item « Le pain au levain ». */
const showAll = () =>
  showEntries({ items: [anItem({ title: 'Le pain au levain' })] }, (entry) => (
    <>
      <ItemCard entry={entry} gestures={DEFAULT_GESTURES.item} reducedMotion={false} />
      <ResumeCard entry={entry} reducedMotion={false} />
      <ForgottenBlock entry={entry} now={Date.parse('2026-12-07T10:00:00Z')} />
      <CategoryTile
        testID="tile"
        category={{ id: 3, display_icon: 'folder', display_color: '#BC5805' }}
        name="Cuisine"
        count={13}
        wide={false}
        label="Cuisine"
        actions={[]}
        onPress={nothing}
      />
      <Shortcuts counts={COUNTS} onOpen={nothing} />
      <BudgetAlert onPress={nothing} />
      <ItemRow entry={entry} q="" last />
    </>
  ));

/** What holds a card that swipes: that of « À lire », then « Reprendre la lecture ». */
const swipeRows = () => screen.getAllByTestId('swipe-row');

/** What is pressed, by what casts its shadow, and its level. */
const surfaces = () =>
  [
    [screen.getByTestId('reading-card'), swipeRows()[0]!, 'card'],
    [screen.getByRole('button', { name: /^Reprendre la lecture/ }), swipeRows()[1]!, 'card'],
    [screen.getByTestId('forgotten-card'), null, 'card'],
    [screen.getByTestId('tile'), null, 'card'],
    [screen.getByRole('button', { name: /^À lire, / }), null, 'row'],
    [screen.getByRole('button', { name: /^Budget du mois/ }), null, 'row'],
    [screen.getByTestId('item-row'), null, 'row'],
  ] as const;

describe('What is pressed goes down one level', () => {
  test('A held card goes down one level', async () => {
    await showAll();
    jest.useFakeTimers();

    for (const [control, around, level] of surfaces()) {
      const raised = around ?? control;
      expect(levelOf(raised)).toBe(level);
      await holdPress(control);
      expect(levelOf(raised)).toBe(level === 'card' ? 'row' : null);
      // What gives way is what casts the shadow, which stays around it; what is in it keeps its size.
      expect(styleOf(raised).transform).toEqual([{ scale: 0.97 }]);
      expect(around === null ? undefined : styleOf(control).transform).toBeUndefined();
      await takeByScroll(control);
      // React Native keeps a press for 130 ms at least.
      await wait(150);
      expect(levelOf(raised)).toBe(level);
    }
  });

  test('A shadow is never animated', async () => {
    await showAll();
    jest.useFakeTimers();

    /** What the engine is told to move of a view, from one style to the next. */
    const movedOf = (host: (typeof raisedNow)[number]) =>
      [styleOf(host), StyleSheet.flatten(host.props.jestInlineStyle) ?? {}].flatMap((style) =>
        [(style as { transitionProperty?: string | string[] }).transitionProperty ?? []].flat(),
      );
    const raisedNow = raisedIn(screen.root!);
    expect(raisedNow.length).toBeGreaterThanOrEqual(surfaces().length);
    for (const [control, around] of surfaces()) {
      for (const move of [holdPress, takeByScroll]) {
        await move(control);
        await wait(150);
        expect(new Set(movedOf(around ?? control))).toEqual(new Set(['transform']));
        expect(givenAnimation(around ?? control)).toBeNull();
        // The card in a view that swipes is not given to the engine at all.
        expect(around === null ? null : [movedOf(control), givenAnimation(control)]).toEqual(
          around === null ? null : [[], null],
        );
      }
    }
  });

  test('A swiped card keeps its shadow', async () => {
    await showEntries({ items: [anItem({ title: 'Le pain au levain' })] }, (entry) => (
      <ItemCard entry={entry} gestures={DEFAULT_GESTURES.item} reducedMotion={false} />
    ));
    const card = screen.getByTestId('reading-card');
    const row = screen.getByTestId('swipe-row');
    const before = layersOf(row);
    expect(before).toHaveLength(1);
    // Round as the card: the shadow is around its place.
    expect(styleOf(row)).toMatchObject({ borderRadius: styleOf(card).borderRadius });

    expect(await startSwipe(card, 'right', 0.2)).toBe(true);
    expect(offsetOf(card)).toBeGreaterThan(0);
    expect(underSwipe()).not.toBeNull();
    expect(raisedIn(row)).toEqual([row]);
    expect(layersOf(row)).toEqual(before);

    await releaseSwipe();
    expect(raisedIn(row)).toEqual([row]);
    expect(layersOf(row)).toEqual(before);
    expect(within(row).getByTestId('reading-card')).toBe(card);
  });
});
