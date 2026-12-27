// The mascot looks over an edge (living-fiche design D8), on the real engine of Reanimated. jest plays no
// CSS animation: what is checked is the movement the engine is given.
import { render, screen } from '@testing-library/react-native';

import { drawnStyle, givenAnimation } from '@/testing/motion';
import { resetSettings } from '@/testing/settings';

import { MascotPeek } from './MascotPeek';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };

beforeEach(resetSettings);

test('it comes up over the edge, sways, and goes back under it, in less than three seconds', async () => {
  await render(<MascotPeek bottom={88} />);

  const frame = screen.getByTestId('mascot-peek', hidden);
  expect(drawnStyle(frame)).toMatchObject({ bottom: 88, height: 76, overflow: 'hidden' });
  const mover = screen.getByTestId('mascot-peeking', hidden);
  // Under its frame before and after: nothing is seen if nothing plays.
  expect(drawnStyle(mover).transform).toEqual([{ translateY: 80 }]);
  const { animationName, animationDuration, animationDelay, animationIterationCount } =
    givenAnimation(mover)!;
  const steps = Object.values(animationName as Record<string, { transform: object[] }>).map(
    ({ transform }) => (transform[0] as { translateY: number }).translateY,
  );
  expect(steps).toEqual([80, 4, 8, 4, 80]);
  expect(Number(animationDelay) + Number(animationDuration)).toBeLessThan(3_000);
  expect(animationIterationCount).toBeUndefined();
});

test('its body and its eye are still, and nobody meets it', async () => {
  await render(<MascotPeek bottom={0} />);

  for (const part of ['mascot-body', 'mascot-strip', 'mascot-eyelid']) {
    for (const view of screen.queryAllByTestId(part, hidden)) {
      expect(givenAnimation(view)).toBeNull();
    }
  }
  expect(screen.queryByTestId('mascot-peek')).toBeNull();
  expect(screen.getByTestId('mascot-peek', hidden).props.pointerEvents).toBe('none');
});
