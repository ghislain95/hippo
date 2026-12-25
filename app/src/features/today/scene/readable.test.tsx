// The clock and the buttons over Aujourd'hui, wherever its page rests, at every hour (today-scene design D5):
// apart from the rest of its scroll, for the time that it takes.
import { processColor } from 'react-native';

import {
  END,
  INK,
  IVORY,
  PAST_BAR,
  PHONE,
  WATER,
  aroundEachTest,
  bar,
  drawn,
  hold,
  inTheme,
  phone,
  restAt,
  showAt,
  strip,
} from './__fixtures__/scene';

import { styleOf } from '@/testing/renderApp';
import { contrast } from '@/ui/colour';

aroundEachTest();

describe('The sea stays at the top once the scene is passed', () => {
  /** The lowest point of an icon of the bar, from the bottom of the bar: 20 points high, in 44. */
  const ICONS_END = 12;

  /** What the clock and the icons are on, wherever the page rests: the strip, whole, in one colour. */
  const underTheBar = () => {
    const [water] = strip();
    // Nobody can stop between the two.
    expect([0, 1]).toContain(water);
    const under = drawn(water === 1 ? 'scene-strip-water' : 'scene-strip-sky');
    const { height, backgroundColor, opacity = 1 } = styleOf(under);
    expect(opacity).toBe(1);
    expect(Number(height)).toBeGreaterThanOrEqual(phone.bar - ICONS_END);
    return String(backgroundColor);
  };
  const colours = new Map<unknown, string>([
    [processColor(INK), INK],
    [processColor(IVORY), IVORY],
  ]);

  describe.each([
    ['an iPhone of 402 points', PHONE, { water: WATER, end: END }],
    ['the date alone', PHONE, { water: WATER, end: 333 }],
    [
      'the smallest iPhone',
      { width: 375, height: 667, bar: 74, tabs: 49 },
      { water: 173, end: 390 },
    ],
  ])(
    'The clock and the buttons are readable wherever the page rests: %s',
    (_name, held, places) => {
      // The six moments, then the minutes before and after the sky changes at once.
      const hours = ['06:40', '08:40', '14:00', '18:30', '20:35', '22:00'];
      const minutes = ['07:09', '07:10', '19:43', '19:44'];
      test.each([
        ['light', hours],
        ['dark', hours],
        ['light', minutes],
        ['dark', minutes],
      ] as const)('in the %s theme, at %j', async (theme, clock) => {
        inTheme(theme);
        await hold(held);
        const turns = places.water + 12;
        const stops = [
          ...Array.from({ length: Math.ceil((places.end + 60) / 12) }, (_, step) => step * 12),
          // Where it turns, and where its edge comes.
          ...[turns - 9, turns - 1, turns, turns + 1].flatMap((at) => [at, at]),
          ...[places.end - PAST_BAR - 1, places.end - PAST_BAR + 1, 4_000],
        ].toSorted((a, b) => a - b);
        for (const time of clock) {
          await showAt(time, {}, places);
          const seen = new Set<string>();
          for (const distance of [-120, ...stops, ...stops.toReversed()]) {
            await restAt(distance);

            const under = underTheBar();
            seen.add(under);
            const { icons, status } = bar();
            const written = [
              status === 'light' ? IVORY : INK,
              ...icons.map((icon) => colours.get(icon)),
            ];
            for (const colour of written) {
              expect(contrast(colour!, under)).toBeGreaterThanOrEqual(4.5);
            }
          }
          expect(seen.size).toBe(2);
        }
      });
    },
  );
});
