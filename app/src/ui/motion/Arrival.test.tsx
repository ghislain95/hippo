// What comes in a row that is already there (filing-sheet design D8). Reanimated alone plays it, which
// jest does not run: what is checked is the movement it is given.
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { styleOf } from '@/testing/renderApp';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { Arrival } from './Arrival';
import { movements } from './movements';

type Props = { plays?: boolean; lands?: boolean };

function Tile({ plays = true, lands = true }: Props) {
  // As the screen it is in, which read the setting of iOS before.
  useReducedMotion();
  return (
    <Arrival testID="tile" plays={() => plays} lands={() => lands} style={{ padding: 4 }}>
      <Text>Tech</Text>
    </Arrival>
  );
}

const given = () => styleOf(screen.getByTestId('tile'));

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

test('it grows into its place from the size of the card that becomes it, as the card lands', async () => {
  await render(<Tile />);
  const { animationName, animationDuration, animationDelay, animationFillMode } = given();

  // A card ends half as wide as its tile (`goalIn`).
  expect(animationName).toEqual({
    from: { opacity: 0, transform: [{ scale: 0.5 }] },
    to: { opacity: 1, transform: [{ scale: 1 }] },
  });
  // Unseen until then.
  expect(animationFillMode).toBe('backwards');
  const [starts, lasts] = [Number(animationDelay), Number(animationDuration)];
  expect(starts).toBeLessThan(movements.leave.duration);
  expect(starts + lasts).toBeGreaterThan(movements.leave.duration);
});

test('without a card on its way, it comes at once', async () => {
  await render(<Tile lands={false} />);

  expect(given()).toMatchObject({ animationDelay: 0, animationDuration: 240 });
});

test('what was there with the row, and anything with reduced motion, does not move', async () => {
  await render(<Tile plays={false} />);
  expect(given()).toEqual({ padding: 4 });
  await screen.unmount();

  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  function Late({ comes }: { comes: boolean }) {
    useReducedMotion();
    return comes ? <Tile /> : null;
  }
  const { rerender } = await render(<Late comes={false} />);
  await act(async () => undefined);
  await rerender(<Late comes />);
  expect(given()).toEqual({ padding: 4 });
});

test('drawn again, it does not come a second time', async () => {
  const { rerender } = await render(<Tile />);
  const { animationName } = given();

  await rerender(<Tile lands={false} />);

  // The very same: Reanimated plays another one from its start.
  expect(given().animationName).toBe(animationName);
});
