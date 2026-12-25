// What lives by itself in the scene of Aujourd'hui, and when it rests (living-today design D3).
import { AccessibilityInfo, processColor } from 'react-native';

import {
  ALL,
  AT_DUSK,
  BY_NIGHT,
  DONE,
  END,
  INK,
  PHONE,
  advance,
  appBecomes,
  aroundEachTest,
  drag,
  drawn,
  film,
  hidden,
  hold,
  layOut,
  layOutScene,
  moved,
  moving,
  scrollTo,
  seas,
  showAt,
  shown,
  times,
  today,
} from './__fixtures__/scene';
import {
  comeTo,
  isSeen,
  page,
  roomHosts,
  rooms,
  showWhole,
  tellContent,
} from '../__fixtures__/thread';

import { fireEvent, within } from 'expo-router/testing-library';
import { showEdition, stories } from '@/features/edition/__fixtures__/edition';
import { anEdition, anItem } from '@/features/offline/__fixtures__/builders';
import { drawnStyle, givenAnimation } from '@/testing/motion';
import { liftPress, touchDown } from '@/testing/press';
import { goBack, press, settle, styleOf } from '@/testing/renderApp';
import { mascotPoses } from '@/ui/art/mascotPoses';

import * as light from './light';
import * as moments from './moments';

/** React Native's own reading of a gradient: one it does not understand is dropped, with no error. */
const { default: readGradient } = jest.requireActual<{
  default: (value: string) => {
    type: string;
    position: { left: number; top: string };
    size: { x: number; y: string };
    colorStops: { color: unknown }[];
  }[];
}>('react-native/Libraries/StyleSheet/processBackgroundImage');

aroundEachTest();

describe('Light plays on the water', () => {
  test('The glitter follows the sun', async () => {
    const glitter = () => today().queryAllByTestId('scene-glitter', hidden).map(styleOf);
    const places: unknown[] = [];
    for (const [time, body] of [
      ['08:00', 'sun'],
      ['13:00', 'sun'],
      ['18:00', 'sun'],
      ['23:00', 'moon'],
    ] as const) {
      await showAt(time);
      const now = new Date(`2026-12-07T${time}:00+01:00`).getTime();
      expect(moments.sunAt(now).body).toBe(body);

      const { left } = styleOf(drawn('scene-sun'));
      places.push(left);
      expect(glitter().map((dashes) => dashes.left)).toEqual([left, left, left]);
      const dashes = today().getAllByTestId('scene-dash', hidden).map(styleOf);
      expect(dashes).toHaveLength(7);
      for (const dash of dashes) {
        // In its colour, right under it, on the seas behind the front wave.
        expect(dash.backgroundColor).toBe(moments.lookAt(now, 'light').sun);
        expect(Number(dash.left) + Number(dash.width) / 2).toBeCloseTo(0);
        expect(Number(dash.top)).toBeGreaterThan(0);
        expect(Number(dash.top)).toBeLessThan(Number(styleOf(drawn('scene-glitter-path')).height));
      }
      // And under it as it goes down with the scroll.
      await scrollTo(100);
      expect(moved('scene-glitter-path')).toEqual([{ translateY: 34 }]);
      expect(moved('scene-sun-path')).toEqual(moved('scene-glitter-path'));
    }
    expect(new Set(places).size).toBe(4);

    await showAt('20:05');
    expect(glitter()).toEqual([]);
  });

  test('one takes the place of the other behind the far sea, where neither is seen', async () => {
    for (const time of ['20:04', '20:05', '04:29', '04:30']) {
      await showAt(time);

      const rings = today().getAllByTestId('scene-sun-ring', hidden).map(styleOf);
      const radius = Math.max(...rings.map(({ width }) => Number(width) / 2));
      /** The top of the outer ring, over the horizon: the hollows of the far sea are 12 under it. */
      const top = Number(styleOf(drawn('scene-sun')).bottom) + radius;
      expect(top).toBeLessThan(-12);
    }
  });

  test('a light fades by what it is made of: iOS draws nothing apart for it', async () => {
    // At its full strength, then a little over the horizon.
    for (const [time, strong] of [
      ['13:00', true],
      ['05:10', false],
      ['19:25', false],
    ] as const) {
      await showAt(time);
      const sun = moments.sunAt(new Date(`2026-12-07T${time}:00+01:00`).getTime());
      const [glitter, shade] = [light.glitterOf(sun), light.shadeOf(sun)];
      expect(shade === 1).toBe(strong);
      expect(shade).toBeGreaterThan(0);

      // Seven dashes, each fainter than the one above, that lie on none other.
      expect(styleOf(drawn('scene-glitter-path')).opacity).toBeUndefined();
      const dashes = today().getAllByTestId('scene-dash', hidden).map(styleOf);
      dashes
        .toSorted((a, b) => Number(a.top) - Number(b.top))
        .forEach((dash, index) =>
          expect(dash.opacity).toBeCloseTo(glitter * (1 - 0.09 * index), 10),
        );

      expect(styleOf(drawn('scene-shade')).opacity).toBeUndefined();
      const ink = Math.round(0.14 * shade * 255);
      for (const { colorStops } of readGradient(
        String(styleOf(drawn('scene-shade')).backgroundImage),
      )) {
        expect(colorStops.map(({ color }) => color)).toEqual(
          [ink, 0].map((alpha) => processColor(`${INK}${alpha.toString(16).padStart(2, '0')}`)),
        );
      }
    }
  });

  test('The light moves with the waves', async () => {
    await showAt('09:00');
    expect(moving()).toEqual(ALL);
    await showAt('21:15');
    expect(moving()).toEqual(AT_DUSK);
    await showAt('23:00');
    expect(moving()).toEqual(BY_NIGHT);

    // What the iPhone moves at each image (living-today design D9).
    expect([ALL, AT_DUSK, BY_NIGHT].map(({ length }) => length)).toEqual([18, 20, 10]);
  });

  test('the shade goes slowly by one band, which brings the same shade back', async () => {
    for (const width of [375, 440, 669]) {
      await hold({ ...PHONE, width });
      await showAt('09:00');
      const { animationName, animationDuration } = givenAnimation(drawn('scene-shade'))!;
      const { from, to } = animationName as Record<
        'from' | 'to',
        { transform: { translateX: number }[] }
      >;
      const gone = Math.abs(to.transform[0]!.translateX - from.transform[0]!.translateX);
      expect((gone * 1_000) / Number(animationDuration)).toBeLessThan(15);
      // Wherever it is, it covers the water from one side to the other.
      expect(Number(styleOf(drawn('scene-shade')).width)).toBe(width + gone);
      const bands = readGradient(String(styleOf(drawn('scene-shade')).backgroundImage));
      expect(bands.length * gone).toBeGreaterThanOrEqual(width + gone);
      bands.forEach(({ type, position, size }, index) => {
        expect(type).toBe('radial-gradient');
        expect(position.left).toBe((index + 0.5) * gone);
        // Nothing of it is left at the top of the water, where the wave would show its edge.
        expect([position.top, size.y]).toEqual(['50%', '50%']);
        expect(size.x).toBeLessThanOrEqual(gone / 2);
      });
    }
  });
});

describe('The scene moves only while it is seen', () => {
  test('The waves rest when they are not seen', async () => {
    await showAt('09:00', { editions: [anEdition('2026-12-07')] });
    expect(moving()).toEqual(ALL);

    await press(today().getByRole('button', { name: 'Régler ta veille' }));
    await settle();
    expect(moving()).toEqual([]);
    await goBack();
    await settle();
    expect(moving()).toEqual(ALL);

    await appBecomes('background');
    expect(moving()).toEqual([]);
    await appBecomes('active');
    expect(moving()).toEqual(ALL);

    await scrollTo(END);
    expect(moving()).toEqual([]);
    await scrollTo(100);
    expect(moving()).toEqual(ALL);
  });

  test('The waves rest after a minute', async () => {
    await showAt('09:00');
    await advance(50_000);
    expect(moving()).toEqual(ALL);

    await advance(10_000);
    expect(moving()).toEqual([]);

    // Shown again, they move again.
    await scrollTo(END);
    await scrollTo(0);
    expect(moving()).toEqual(ALL);
  });

  test('The waves are still with reduced motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    for (const time of ['09:00', '23:00']) {
      await showAt(time);
      expect(moving()).toEqual([]);
      await advance(10_000);
      expect(moving()).toEqual([]);

      expect(today().getAllByTestId('scene-dash', hidden)).toHaveLength(7);
      expect(today().queryAllByTestId('scene-star', hidden)).toHaveLength(time === '23:00' ? 9 : 0);
      // Each stopped where it is seen.
      for (const light of today().queryAllByTestId(/^scene-(stars|glitter)$/, hidden)) {
        const { from, to } = givenAnimation(light)!.animationName as Record<
          'from' | 'to',
          { opacity: number }
        >;
        expect(Math.min(from.opacity, to.opacity)).toBeGreaterThan(0.3);
      }
    }
  });
});

describe("What lived in Aujourd'hui is still there", () => {
  test("Nothing that lived has left Aujourd'hui", async () => {
    for (const [time, pose, stars] of [
      ['09:00', 'awake', 0],
      ['23:00', 'asleep', 9],
    ] as const) {
      const now = `2026-12-16T${time}:00+01:00`;
      await showEdition(
        { general: stories(6), tech: stories(4) },
        { now, content: { items: [anItem({ title: 'Tarte tatin' })] } },
      );
      await layOutScene();
      for (const [testID, y, height] of [
        ['edition', 500, 1_500],
        ['edition-morning', 0, 1_400],
        ['edition-view', 0, 1_300],
        ['edition-general', 90, 640],
        ['edition-tech', 760, 400],
      ] as const) {
        await layOut(testID, y, height);
      }
      // The rooms of the thread: over the edition, between its two sections, then over « À lire ».
      for (const [index, y] of [428, 700, 2_000].entries()) {
        await fireEvent(roomHosts()[index]!, 'layout', {
          nativeEvent: { layout: { x: 0, y, width: PHONE.width, height: 72 } },
        });
      }
      await tellContent(2_600);
      await advance(50);

      // The pose of the hour, in its place, and its blink with its eyes open.
      expect(Object.values(mascotPoses[pose].images)).toContain(
        drawn('mascot-drawing').props.source,
      );
      expect(moving()).toEqual(expect.arrayContaining(['mascot-body']));
      const blinks = await film(6_000, () => {
        const eyelid = today().queryByTestId('mascot-eyelid', hidden);
        return eyelid !== null && styleOf(eyelid).opacity === 1;
      });
      expect(blinks.includes(true)).toBe(pose === 'awake');

      // Three waves, each at its pace; the sun, then the moon and its stars.
      const paces = seas.map((sea) => givenAnimation(drawn(`wave-${sea}-drift`))!);
      expect(paces.map(({ animationPlayState }) => animationPlayState)).toEqual(
        times(3, 'running'),
      );
      expect(new Set(paces.map(({ animationDuration }) => animationDuration)).size).toBe(3);
      expect(styleOf(drawn('scene-sun-disc')).backgroundColor).toBe(
        moments.lookAt(new Date(now).getTime(), 'light').sun,
      );
      expect(today().queryAllByTestId('scene-star', hidden)).toHaveLength(stars);
      // The light on the water.
      expect(moving().filter((testID) => testID === 'scene-glitter')).toHaveLength(3);
      expect(today().getAllByTestId('scene-dash', hidden)).toHaveLength(7);

      // A finger on the mascot: it answers in its place, and leaves bubbles.
      const atRest = JSON.stringify(moved('scene-answer'));
      await touchDown(drawn('scene-press'));
      await liftPress(drawn('scene-press'));
      const answers = await film(2_200, () => ({
        moves: JSON.stringify(moved('scene-answer')) !== atRest,
        bubbles: today()
          .getAllByTestId(/^bubbles-(ring|group)$/, hidden)
          .some((bubble) => drawnStyle(bubble).opacity! > 0),
      }));
      expect(answers.some(({ moves }) => moves)).toBe(true);
      expect(answers.some(({ bubbles }) => bubbles)).toBe(true);
      expect(answers.at(-1)).toEqual({ moves: false, bubbles: false });

      // Down: the mascot dives and leans, the strip comes with its line, a block enters.
      expect(shown('edition-tech')).toBe(0);
      await drag(200);
      expect(moved('scene-mascot')).toEqual([{ translateY: 124 }, { rotate: '34deg' }]);
      // Its top is 1,260 points down the page, of which 675 are seen.
      for (const distance of [END, 565]) {
        await scrollTo(distance);
      }
      expect(shown('edition-tech')).toBe(0);
      await scrollTo(595);
      const entering = await film(500, () => shown('edition-tech')!);
      expect(entering.some((opacity) => opacity > 0 && opacity < 1)).toBe(true);
      expect(entering.at(-1)).toBe(1);
      expect([shown('scene-strip-turn'), shown('scene-strip-edge')]).toEqual([1, 1]);
      expect(within(drawn('scene-strip-edge')).getByTestId('ink-line-stroke', hidden)).toBeTruthy();

      // On, in the room between the two sections: the thread is drawn to its middle, the mascot at its tip.
      await comeTo(500 + 700 + 36 - 0.6 * 675);
      const room = rooms()[1]!;
      expect(room.drawn).toBeCloseTo(0.5, 1);
      expect(isSeen(room)).toBe(true);
      await comeTo(2_600 - 675);
      expect(rooms().map(({ drawn }) => drawn)).toEqual([1, 1, 1]);

      // Then « J'ai terminé »: back to the top, where the mascot hops.
      await press(today().getByRole('button', { name: DONE }));
      await scrollTo(0);
      const hop = await film(1_000, () => -Number(moved('scene-mascot')![0]!.translateY));
      expect(Math.max(...hop)).toBeCloseTo(6, 0);
      expect(moved('scene-mascot')).toEqual([{ translateY: 0 }, { rotate: '0deg' }]);
      expect([shown('scene-strip-turn'), shown('scene-strip-edge')]).toEqual([0, 0]);
    }
  });

  test('Nothing more moves by itself', async () => {
    /**
     * Where everything of the page that Reanimated can move is now, but the scene. Not its shadows, which
     * follow the sun from one minute to the next.
     */
    const restOfPage = () =>
      drawn('today-screen')
        .queryAll(
          ({ props }) =>
            props.jestAnimatedStyle !== undefined &&
            !/^(scene|wave|mascot|bubbles)/.test(String(props.testID)),
        )
        .map((view) => {
          const { opacity, transform } = drawnStyle(view);
          return JSON.stringify([view.props.testID, opacity, transform]);
        });
    for (const [time, living] of [
      ['09:00', ALL],
      ['21:15', AT_DUSK],
      ['23:00', BY_NIGHT],
    ] as const) {
      await showWhole({ now: `2026-12-16T${time}:00+01:00` });
      await layOut('edition-head', 0, 90);
      await layOut('reading-head', 0, 57);
      await advance(50);
      // Every block has entered, every stroke was drawn, and the page is back at its top.
      await drag(400);
      await comeTo(page.end);
      await comeTo(0);
      await advance(600);
      const before = restOfPage();
      expect(before.length).toBeGreaterThan(20);

      for (let second = 2; second < 59; second += 1) {
        await advance(1_000);
        expect(moving()).toEqual(living);
        expect(restOfPage()).toEqual(before);
      }
      await advance(3_000);
      expect(moving()).toEqual([]);
      expect(restOfPage()).toEqual(before);
    }
  });
});
