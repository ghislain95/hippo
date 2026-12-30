// The sign of a wait (bare-screens design D1), on the real engine of Reanimated. jest plays no CSS
// animation: what is checked is the movement the engine is given.
import { render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import type { CSSAnimationProperties } from 'react-native-reanimated';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';
import { Button } from '@/ui/Button';
import { themeFor } from '@/ui/theme/theme';

import manifest from '../../../art/manifest.json';

import { WAIT_WAVES, WaitWave } from './WaitWave';

jest.unmock('react-native-reanimated');

const hidden = { includeHiddenElements: true };
const given = (testID: string) => givenAnimation(screen.getByTestId(testID, hidden))!;
/** Where an animation starts and ends, in points from its place. */
const waysOf = ({ animationName }: CSSAnimationProperties) => {
  const { from, to } = animationName as Record<
    'from' | 'to',
    { transform: { translateX: number }[] }
  >;
  return [from, to].map(({ transform }) => transform[0]!.translateX);
};

beforeEach(resetReducedMotion);
afterEach(() => jest.restoreAllMocks());

describe('One sign says that something is waited for', () => {
  test('The sign runs while something is waited for', async () => {
    const send = (busy: boolean) => <Button label="Envoyer" busy={busy} onPress={jest.fn()} />;
    await render(send(false));
    expect(screen.queryByTestId('wait-wave', hidden)).toBeNull();
    await screen.rerender(send(true));

    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeBusy();
    const { width } = WAIT_WAVES.small;
    const [start, end] = waysOf(given('wait-frame'));
    // From beyond one side to beyond the other, what it holds going back by as much: a swell that is still.
    expect(start).toBeLessThan(0);
    expect(end).toBe(width);
    expect(waysOf(given('wait-ink'))).toEqual([-start!, -end!]);
    for (const testID of ['wait-frame', 'wait-ink']) {
      expect(given(testID)).toMatchObject({
        animationDuration: given('wait-frame').animationDuration,
        animationTimingFunction: 'linear',
        animationIterationCount: 'infinite',
      });
    }
    const [image] = screen
      .getByTestId('wait-ink', hidden)
      .queryAll(({ type }) => type === 'Image' || type === 'RCTImageView');
    expect(StyleSheet.flatten(image!.props.style).tintColor).toBe(themeFor('light').onAction);
  });

  test('The sign of a wait keeps still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    await render(<WaitWave colour="#000000" />);

    expect(await screen.findByTestId('wait-breath', hidden)).toBeOnTheScreen();
    expect(screen.queryByTestId('wait-frame', hidden)).toBeNull();
    const { animationName, animationIterationCount } = given('wait-breath');
    expect(animationIterationCount).toBe('infinite');
    expect(animationName).toEqual({ from: { opacity: 1 }, to: { opacity: expect.any(Number) } });
  });

  test('The sign is read only where nothing else says it', async () => {
    await render(<WaitWave colour="#000000" label="Envoi au serveur…" />);
    expect(screen.getByRole('progressbar', { name: 'Envoi au serveur…' })).toBeBusy();

    await screen.rerender(<WaitWave colour="#000000" />);
    expect(screen.queryByTestId('wait-wave')).toBeNull();
    expect(screen.getByTestId('wait-wave', hidden)).toBeOnTheScreen();
  });

  test('each size is drawn three pixels by point', () => {
    const images = [
      manifest.images['art/wait-wave.png'],
      manifest.images['art/wait-wave-small.png'],
    ];
    expect(images.map(({ width, height }) => [width / 3, height / 3])).toEqual(
      [WAIT_WAVES.large, WAIT_WAVES.small].map(({ width, height }) => [width, height]),
    );
  });
});
