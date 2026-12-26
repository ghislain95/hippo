// The shapes of a row that swipes (reading-gestures design D6): a line of an edition, in the
// colour of the page with a hairline above it (today-scene design D10), and a rounded card of « À
// lire », which draws its own surface and border, so that no square corner shows over the colour
// while it moves.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';

import { offsetOf, releaseSwipe, startSwipe, SWIPE_WIDTH, underSwipe } from '@/testing/swipe';

import { SwipeRow, type SwipeAction, type SwipeShape } from './SwipeRow';
import tokens from './theme/tokens.json';

const light = tokens.colors.light;

const read: SwipeAction = { word: 'Lu', icon: 'envelope.open', colour: 'accent', leaves: true };
const pin: SwipeAction = { word: 'Épingler', icon: 'pin', colour: 'warning', leaves: false };

const swiped = jest.fn<Promise<boolean>, [SwipeAction]>();

async function showRow(shape: SwipeShape): Promise<void> {
  await render(
    <SwipeRow shape={shape} reducedMotion actions={{ right: read, left: pin }} onSwiped={swiped}>
      <Text>Le Phare du Nord</Text>
    </SwipeRow>,
  );
}

const styleOf = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style);

const row = () => screen.getByText('Le Phare du Nord');

beforeEach(() => {
  jest.useFakeTimers();
  swiped.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('A card that swipes', () => {
  test('is rounded outside and on what moves, which clips the colour under it', async () => {
    await showRow({ kind: 'card' });

    expect(styleOf('swipe-row')).toMatchObject({
      borderRadius: tokens.radius.card,
      overflow: 'hidden',
    });
    expect(styleOf('swipe-moving').borderRadius).toBe(tokens.radius.card);
  });

  test('has no hairline', async () => {
    await showRow({ kind: 'card' });

    expect(styleOf('swipe-row').borderTopWidth).toBeUndefined();
    expect(styleOf('swipe-row').borderTopColor).toBeUndefined();
  });

  test('has no background of its own, while it moves too', async () => {
    await showRow({ kind: 'card' });
    expect(styleOf('swipe-moving').backgroundColor).toBeUndefined();

    await startSwipe(row(), 'left', 0.2);

    expect(underSwipe()).toEqual({ word: 'Épingler', colour: light.warning });
    expect(styleOf('swipe-moving').backgroundColor).toBeUndefined();
    expect(offsetOf(row())).toBe(-0.2 * SWIPE_WIDTH);
    await releaseSwipe();
  });

  // Over two lines, as « Ne plus reprendre » in large texts, a text is as wide as the card: at the wrong
  // end of its width, the card would still hide it.
  test.each([
    ['right', 'Lu', 'left'],
    ['left', 'Épingler', 'right'],
  ] as const)('swiped to the %s, writes « %s » against its %s edge', async (side, word, edge) => {
    await showRow({ kind: 'card' });
    await startSwipe(row(), side, 0.5);

    const shown = screen.getByText(word, { includeHiddenElements: true });
    expect(StyleSheet.flatten(shown.props.style).textAlign).toBe(edge);
    expect(styleOf('swipe-background').justifyContent).toBe(
      edge === 'left' ? 'flex-start' : 'flex-end',
    );
    await releaseSwipe();
  });

  test('comes back when its action stays', async () => {
    await showRow({ kind: 'card' });

    await startSwipe(row(), 'left', 0.5);
    await releaseSwipe();

    expect(swiped).toHaveBeenLastCalledWith(pin);
    expect(underSwipe()).toBeNull();
    expect(offsetOf(row())).toBe(0);
  });

  test('stays out when its action leaves', async () => {
    await showRow({ kind: 'card' });

    await startSwipe(row(), 'right', 0.5);
    await releaseSwipe();

    expect(swiped).toHaveBeenLastCalledWith(read);
    // Slid out: the colour of what it did shows where it was, until its list drops it.
    expect(underSwipe()).toEqual({ word: 'Lu', colour: light.accent });
  });

  test('comes back when its action leaves but was not done', async () => {
    swiped.mockResolvedValue(false);
    await showRow({ kind: 'card' });

    await startSwipe(row(), 'right', 0.5);
    await releaseSwipe();

    expect(swiped).toHaveBeenLastCalledWith(read);
    expect(underSwipe()).toBeNull();
    expect(offsetOf(row())).toBe(0);
  });
});

describe('A line that swipes', () => {
  test('has a hairline above it unless it is the first, and is in the colour of the page', async () => {
    await showRow({ kind: 'line', first: false });

    expect(styleOf('swipe-row')).toMatchObject({
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: light.border,
      overflow: 'hidden',
    });
    expect(styleOf('swipe-row').borderRadius).toBeUndefined();
    expect(styleOf('swipe-moving')).toMatchObject({ backgroundColor: light.background });
    expect(styleOf('swipe-moving').borderRadius).toBeUndefined();
    // What is in it gives way by itself.
    expect(styleOf('swipe-row').transform).toBeUndefined();
  });

  test('the first has none', async () => {
    await showRow({ kind: 'line', first: true });

    expect(styleOf('swipe-row').borderTopWidth).toBe(0);
  });
});
