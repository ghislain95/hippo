// How the ink of a gauge ends (news-screens design D4). What a finger, a touch and VoiceOver do to it is
// tested on its page, in `features/news/topicCards.test.tsx`.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { InkGauge } from './InkGauge';
import { GestureRoot } from './motion/GestureRoot';

const PLACES = [
  { name: 'Moins', detail: '1 événement' },
  { name: 'Normal', detail: '2 événements' },
  { name: 'Plus', detail: '3 événements' },
];

const show = (at: number) =>
  render(
    <GestureRoot>
      <InkGauge
        places={PLACES}
        at={at}
        onSet={async () => undefined}
        enabled
        label="Place"
        colours={{ fill: '#204060', on: '#ffffff' }}
        panID="pan"
      />
    </GestureRoot>,
  );

const stylesOf = (id: string) =>
  screen
    .getAllByTestId(id)
    .map((view) => StyleSheet.flatten(view.props.style) as Record<string, unknown>);
const points = (value: unknown) => Number(value);
const percent = (value: unknown) => {
  expect(value).toMatch(/^[\d.]+%$/);
  return parseFloat(String(value)) / 100;
};

test('The notch where the ink stops stays inside its rounded end', async () => {
  await show(1);

  const [track = {}] = stylesOf('gauge-track');
  const [ink = {}] = stylesOf('gauge-ink');
  const height = points(track.height) - 2 * points(track.borderWidth);
  // iOS never rounds more than half of the height.
  const radius = Math.min(points(ink.borderRadius), height / 2);

  const notches = stylesOf('gauge-notch');
  expect(notches).toHaveLength(PLACES.length - 1);
  notches.forEach((notch, index) => {
    // Seen where there is no ink.
    expect(notch.backgroundColor).toBe('#ffffff');
    // At the share of its place, where the ink ends (`topicCards.test.tsx`).
    expect(percent(notch.left)).toBeCloseTo((index + 1) / PLACES.length, 5);
    // How far the rounding has gone back from there, at the corner of the notch the furthest from the middle.
    const corner = height * Math.max(0.5 - percent(notch.top), 0.5 - percent(notch.bottom));
    const back = radius - Math.sqrt(radius ** 2 - corner ** 2);
    // A third of a point more: iOS sets both on its own pixels.
    const end = points(notch.marginLeft) + points(notch.width);
    expect(end).toBeLessThanOrEqual(-(back + 1 / 3));
  });
});
