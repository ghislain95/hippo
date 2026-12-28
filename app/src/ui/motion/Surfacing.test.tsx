// What comes up out of the water that goes down (rising-sea design D10). Reanimated alone plays it, which
// jest does not run: what is checked is the movement it is given.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { styleOf } from '@/testing/renderApp';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { Surfacing } from './Surfacing';

const onLayout = jest.fn();

/** The water over it, which tells that it goes down. */
const falling = new Set<() => void>();
const onFall = (surface: () => void) => {
  falling.add(surface);
  return () => void falling.delete(surface);
};
const fall = () => act(async () => falling.forEach((surface) => surface()));

function Cards({ under }: { under: boolean }) {
  // As the screen it is in, which read the setting of iOS before.
  useReducedMotion();
  return (
    <Surfacing under={() => under} onFall={onFall} onLayout={onLayout}>
      <Text>Helm</Text>
    </Surfacing>
  );
}

const given = () => styleOf(screen.getByTestId('surfacing'));
const PLACE = { flexGrow: 1 };

beforeEach(() => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
});

test('it comes up from under its place as the water goes down, once, a little over it, then to it', async () => {
  const { rerender } = await render(<Cards under />);
  // Nobody sees it: it is at its place, should the water never tell.
  expect(given()).toEqual(PLACE);

  await fall();
  const { animationName, animationDuration, animationFillMode, ...rest } = given();
  expect(animationName).toEqual({
    from: { transform: [{ translateY: 240 }] },
    '72%': { transform: [{ translateY: -14 }] },
    to: { transform: [{ translateY: 0 }] },
  });
  // Nothing holds it elsewhere than at its place, before nor after.
  expect([animationDuration, animationFillMode]).toEqual([620, undefined]);
  expect(rest).toMatchObject(PLACE);
  expect(rest).not.toHaveProperty('transform');

  // The very same, whatever is asked or told later: Reanimated plays another one from its start.
  await rerender(<Cards under={false} />);
  await fall();
  expect(given().animationName).toBe(animationName);
});

test('without water when it comes, it is at its place, and stays there', async () => {
  const { rerender } = await render(<Cards under={false} />);
  await rerender(<Cards under />);
  await fall();

  expect([given(), falling.size]).toEqual([PLACE, 0]);
});

test('gone before the water goes down, it waits for nothing', async () => {
  await render(<Cards under />);
  expect(falling.size).toBe(1);
  await screen.unmount();

  expect(falling.size).toBe(0);
});

test('with reduced motion it does not move', async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  function Late({ comes }: { comes: boolean }) {
    useReducedMotion();
    return comes ? <Cards under /> : null;
  }
  const { rerender } = await render(<Late comes={false} />);
  await act(async () => undefined);
  await rerender(<Late comes />);
  await fall();

  expect(given()).toEqual(PLACE);
});

test('it takes no touch itself, and tells its place, that its movement does not change', async () => {
  await render(<Cards under />);

  expect(screen.getByTestId('surfacing')).toHaveProp('pointerEvents', 'box-none');
  const event = { nativeEvent: { layout: { x: 0, y: 104, width: 370, height: 640 } } };
  await fireEvent(screen.getByTestId('surfacing'), 'layout', event);
  expect(onLayout).toHaveBeenCalledWith(event);
});
