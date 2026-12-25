// A progress as a ring (glass-bars design D4): two halves that turn, each behind its own half of the
// ring, by a transform alone.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, useColorScheme } from 'react-native';

import { CATEGORY_PALETTE } from './categoryPalette';
import { contrast } from './colour';
import tokens from './theme/tokens.json';
import { ProgressRing } from './ProgressRing';

const hidden = { includeHiddenElements: true };
const styleOf = (id: string) =>
  StyleSheet.flatten(screen.getByTestId(id, hidden).props.style) as Record<string, unknown>;
/** How far each half has turned, in degrees: the right one, then the left one. */
const turned = () =>
  ['ring-right', 'ring-left'].map((id) => {
    const [step] = styleOf(id).transform as [{ rotate: string }];
    return step.rotate;
  });

test.each([
  [0, ['0deg', '0deg']],
  [25, ['90deg', '0deg']],
  [50, ['180deg', '0deg']],
  [75, ['180deg', '90deg']],
  [100, ['180deg', '180deg']],
])('at %d %, its right half is filled first, then its left one', async (percent, degrees) => {
  await render(<ProgressRing percent={percent} colour="#3A5BC7" size={36} />);

  expect(turned()).toEqual(degrees);
});

test('it has the colour given over a track, and is silent for VoiceOver', async () => {
  await render(<ProgressRing percent={42} colour="#3A5BC7" size={36} />);

  for (const arc of screen.getAllByTestId('ring-arc', hidden)) {
    expect(StyleSheet.flatten(arc.props.style).borderColor).toBe('#3A5BC7');
  }
  const ring = screen.getByTestId('progress-ring', hidden);
  expect(ring).toHaveProp('accessibilityElementsHidden', true);
  expect(ring).toHaveProp('accessibilityValue', { min: 0, max: 100, now: 42 });
});

/**
 * What the glass of iOS is over the page: the dark one from what was measured on the simulator, where
 * `textMuted` is 4.2:1; the light one, which was not, as light as the page.
 */
const GLASS = { light: '#F5F5F5', dark: '#3C3C3C' } as const;

/** `top` drawn over `base` at this opacity. */
function drawn(top: string, base: string, opacity: number): string {
  const channels = [1, 3, 5].map((at) => {
    const [a, b] = [base, top].map((hex) => Number.parseInt(hex.slice(at, at + 2), 16)) as [
      number,
      number,
    ];
    return Math.round(a + (b - a) * opacity)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

test.each(['light', 'dark'] as const)(
  'its track is seen on the glass, and is not taken for the arc: %s',
  async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await render(<ProgressRing percent={0} colour="#3A5BC7" size={36} />);
    const { borderColor, opacity } = styleOf('ring-track');
    const track = drawn(String(borderColor), GLASS[scheme], Number(opacity ?? 1));

    expect(contrast(track, GLASS[scheme])).toBeGreaterThanOrEqual(2);
    const arcs = [
      tokens.colors[scheme].accent,
      ...CATEGORY_PALETTE.map((shades) => shades[scheme]),
    ];
    for (const arc of arcs) {
      expect(contrast(arc, track)).toBeGreaterThanOrEqual(2);
    }
  },
);
