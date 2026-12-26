// A card that settles once the screen it opened is back in it (card-opening, cards-that-open design D5), on
// real routes and the real engine of Reanimated. jest cannot move a screen (`testing/transition`), and plays
// no CSS animation: what is checked is the one that is given. On the screens of the app:
// `features/navigation/landing.test.tsx`.
import {
  AccessibilityInfo,
  StyleSheet,
  Text,
  type ViewInstance,
  type ViewProps,
} from 'react-native';
import { cubicBezier } from 'react-native-reanimated';
import { useEffect, useRef, useState } from 'react';

import { givenAnimation, resetReducedMotion } from '@/testing/motion';
import { moveTo, resetTransition, runBack, slideBack } from '@/testing/transition';
import tokens from '@/ui/theme/tokens.json';

import { Landing } from './Landing';
import { movements } from './movements';
import { Pressable } from './Pressable';

// After what is above, which has the real engine by then: this library puts the mock back for what is
// loaded after it.
import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { GrowingLink, grownScreens, resetZoom } from '@/testing/fakeZoom';

jest.unmock('react-native-reanimated');

jest.mock('./useTransitionValues', () => ({
  useTransitionValues: () =>
    jest.requireActual<typeof import('@/testing/transition')>('@/testing/transition').transition,
}));

const hidden = { includeHiddenElements: true };
type Host = ReturnType<typeof screen.getByTestId>;

function Card({ name }: { name: string }) {
  const card = useRef<ViewInstance>(null);
  return (
    <Landing card={card}>
      <GrowingLink href={{ pathname: '/item/[id]', params: { id: name } }}>
        <Pressable ref={card} role="button" accessibilityLabel={name}>
          <Text>{name}</Text>
        </Pressable>
      </GrowingLink>
    </Landing>
  );
}

/** Takes the link of « Trois » away, and leaves its card: it opens nothing any more. */
let takeLinkAway = () => undefined as void;
function Cards() {
  const [linked, setLinked] = useState(true);
  useEffect(() => {
    takeLinkAway = () => setLinked(false);
  }, []);
  const alone = useRef<ViewInstance>(null);
  return (
    <>
      <Card name="Un" />
      <Landing card={alone}>
        {linked ? (
          <GrowingLink href={{ pathname: '/item/[id]', params: { id: 'Trois' } }}>
            <Pressable role="button" accessibilityLabel="Trois" />
          </GrowingLink>
        ) : (
          <Pressable role="button" accessibilityLabel="Trois" />
        )}
      </Landing>
      <Card name="Deux" />
    </>
  );
}

const Item = () => <Text>Ouvert</Text>;

const show = () =>
  renderRouter({ _layout: () => <Stack />, index: Cards, 'item/[id]': Item, other: Item });

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const button = (name: string) => screen.getByRole('button', { name, ...hidden });
const touch = async (name: string) => {
  await fireEvent.press(button(name));
  await wait(50);
};

/** The two screens on top of the stack. */
function screens(): { below: Host; top: Host } {
  const [below, top] = screen.root!.queryAll((node) => node.type === 'RNSScreen').slice(-2);
  return { below: below!, top: top! };
}
/** iOS tells something of the movement of a screen. */
const tell = (host: Host, event: string) =>
  act(async () => host.props[event]({ nativeEvent: { dismissCount: 1 } }));

async function endOpening(): Promise<void> {
  const { below, top } = screens();
  await tell(below, 'onWillDisappear');
  await moveTo(0, 1);
  await tell(below, 'onDisappear');
  await tell(top, 'onAppear');
}
async function open(name: string): Promise<void> {
  await touch(name);
  await endOpening();
}

const startReturn = () => tell(screens().below, 'onWillAppear');
const endReturn = async () => {
  const { below, top } = screens();
  await tell(top, 'onDismissed');
  await tell(below, 'onAppear');
};

const ring = () => screen.queryAllByTestId('landing-ring', hidden);
/** The names of the cards that settle now. */
const settling = () =>
  screen
    .getAllByTestId('landing-card', hidden)
    .filter((card) => givenAnimation(card) !== null)
    .map((card) => {
      const [name] = card.queryAll((node) => node.props.role === 'button');
      return String(name?.props.accessibilityLabel);
    });
const expectNothing = () => {
  expect(settling()).toEqual([]);
  expect(ring()).toEqual([]);
};

beforeEach(() => {
  resetReducedMotion();
  resetZoom();
  resetTransition();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('A card settles when its screen is back in it', () => {
  test('A card settles once', async () => {
    await show();
    expectNothing();
    await open('Un');
    expectNothing();

    await startReturn();
    expectNothing();
    await runBack();
    expect(settling()).toEqual(['Un']);
    expect(ring()).toHaveLength(1);

    // The end that iOS tells later starts nothing again.
    await wait(430);
    await endReturn();
    expect(ring()).toHaveLength(1);
    await wait(movements.ring.duration - 430);
    expectNothing();
    await wait(5_000);
    expectNothing();

    // It does it again at its next return, and not another card.
    await open('Un');
    await startReturn();
    await runBack();
    expect(settling()).toEqual(['Un']);
  });

  test('it gives way by a hair, and one outline of ink leaves its edge', async () => {
    await show();
    await fireEvent(screen.getAllByTestId('landing', hidden)[0]!, 'layout', {
      nativeEvent: { layout: { x: 16, y: 300, width: 300, height: 100 } },
    });
    await open('Un');
    await startReturn();
    await runBack();

    const [card] = screen.getAllByTestId('landing-card', hidden);
    const at = (scale: number) => ({ transform: [{ scale }] });
    expect(givenAnimation(card!)).toMatchObject({
      // The curve is played by each step: down at once, then all of it to come back.
      animationName: {
        from: { ...at(1), animationTimingFunction: 'linear' },
        '13%': at(0.982),
        to: at(1),
      },
      animationDuration: 300,
      animationTimingFunction: cubicBezier(...movements.settle.curve),
    });
    // At rest by its own style: whatever becomes of the movement, it is whole.
    expect(StyleSheet.flatten(card!.props.style).transform).toBeUndefined();

    const [outline] = ring();
    expect(givenAnimation(outline!)).toMatchObject({
      animationName: {
        from: { opacity: 0.55, transform: [{ scaleX: 1 }, { scaleY: 1 }] },
        to: { opacity: 0, transform: [{ scaleX: 322 / 300 }, { scaleY: 122 / 100 }] },
      },
      animationDuration: 620,
    });
    for (const view of [card!, outline!]) {
      expect(givenAnimation(view)).not.toHaveProperty('animationIterationCount');
    }
    expect(StyleSheet.flatten(outline!.props.style)).toMatchObject({
      position: 'absolute',
      borderColor: tokens.colors.light.text,
      borderRadius: tokens.radius.card,
      // Unseen until it is played, and after.
      opacity: 0,
    });
    expect(StyleSheet.flatten(outline!.props.style).backgroundColor).toBeUndefined();
  });

  test('A card settles when it lands, not when the finger lets go', async () => {
    await show();
    await open('Un');
    await startReturn();
    // The progress is at its end while the screen still flies to the card.
    await slideBack();
    expectNothing();

    await wait(230);
    expectNothing();
    await wait(20);
    expect(settling()).toEqual(['Un']);

    await wait(200);
    await endReturn();
    await wait(movements.ring.duration - 200);
    expectNothing();
  });

  test('it does not take the end of the opening, told again, for the one of the return', async () => {
    await show();
    await open('Un');
    await wait(5_000);
    await tell(screens().below, 'onWillAppear');
    await moveTo(0.999, 1);
    expectNothing();

    await runBack();
    expect(settling()).toEqual(['Un']);
  });

  test('it settles at the end that iOS tells, if nothing said that it had landed', async () => {
    await show();
    await open('Un');
    await tell(screens().below, 'onWillAppear');
    await wait(800);
    expectNothing();

    await endReturn();

    expect(settling()).toEqual(['Un']);
    await wait(movements.ring.duration);
    expectNothing();
  });

  test('told of the end while it still flies, it settles then, and once', async () => {
    await show();
    await open('Un');
    await startReturn();
    await moveTo(0.3, 0.6, 1);
    await wait(100);
    await endReturn();
    expect(settling()).toEqual(['Un']);

    await wait(movements.ring.duration);
    expectNothing();
    await wait(1_000);
    expectNothing();
  });

  test('opened again before iOS told the end, it settles at its next return too', async () => {
    await show();
    await open('Un');
    const { top } = screens();
    await startReturn();
    await runBack();
    await tell(top, 'onDismissed');

    await open('Un');
    // Longer than the first return could still be waited for.
    await wait(2_000);
    await startReturn();
    await runBack();

    expect(settling()).toEqual(['Un']);
  });

  test('A card that settles can be touched', async () => {
    await show();
    await open('Un');
    await startReturn();
    await runBack();
    await endReturn();
    expect(ring()).toHaveLength(1);
    // The outline takes no touch, and holds nothing.
    expect(ring()[0]!.props.pointerEvents).toBe('none');

    await touch('Un');

    expect(screen).toHavePathname('/item/Un');
    expect(grownScreens()).toEqual(['/item/Un', '/item/Un']);
    // Its screen grows from the card at rest.
    expectNothing();
  });
});

describe('What did not come back settles nothing', () => {
  test('a screen pulled half way and let go', async () => {
    await show();
    await open('Un');
    await startReturn();
    await moveTo(0.2, 0.5, 0.62, 0.4, 0.1, 0);
    await tell(screens().top, 'onGestureCancel');
    await wait(5_000);
    expectNothing();

    // Closed for good, it is in its card.
    await startReturn();
    await runBack();
    expect(settling()).toEqual(['Un']);
  });

  test('a page covered whole then found again, by what no card opened', async () => {
    await show();
    // « Pas à pas », an image: no route, and for iOS the same movements as those of a screen.
    const coverAndFind = async () => {
      const page = screen.root!.queryAll((node) => node.type === 'RNSScreen').at(-1)!;
      await tell(page, 'onWillDisappear');
      await moveTo(0, 0.5, 1);
      await tell(page, 'onDisappear');
      await wait(3_000);
      await tell(page, 'onWillAppear');
      await runBack();
      await tell(page, 'onAppear');
    };
    await coverAndFind();
    expectNothing();

    await open('Un');
    // Over what the card opened, which is found again and not closed.
    await coverAndFind();
    expectNothing();
    await startReturn();
    await runBack();
    await endReturn();
    await wait(movements.ring.duration);

    await coverAndFind();
    expectNothing();
  });

  test('the page found again at once from further than what the card opened', async () => {
    await show();
    await open('Un');
    await act(async () => router.push('/other'));
    await wait(50);
    const page = screen.root!.queryAll((node) => node.type === 'RNSScreen')[0]!;

    // A touch on the tab: the screen on top slides away, over the page.
    await tell(page, 'onWillAppear');
    await runBack();
    expectNothing();
    await act(async () => router.dismissAll());
    await tell(page, 'onAppear');
    expectNothing();

    // Nor when the app takes both away itself, before iOS moves them.
    await open('Un');
    await act(async () => router.push('/other'));
    await wait(50);
    await act(async () => router.dismissAll());
    await tell(page, 'onWillAppear');
    await runBack();
    await tell(page, 'onAppear');
    expectNothing();
  });

  test('but the screen of the card, found again from under others, still comes back into it', async () => {
    await show();
    await open('Un');
    await act(async () => router.push('/other'));
    await wait(50);
    await act(async () => router.push('/item/Loin'));
    await wait(5_000);
    await act(async () => router.dismiss(2));
    await wait(5_000);
    expect(screen).toHavePathname('/item/Un');
    expectNothing();

    await startReturn();
    await runBack();
    expect(settling()).toEqual(['Un']);
  });

  test('a screen that the app closes itself is back in its card', async () => {
    await show();
    await open('Un');
    const { below } = screens();

    await act(async () => router.back());
    await wait(50);
    expectNothing();
    await tell(below, 'onWillAppear');
    await runBack();

    expect(settling()).toEqual(['Un']);
  });

  test('the end of a return told once the next card is touched', async () => {
    await show();
    await open('Un');
    const { below, top } = screens();
    await startReturn();
    await tell(top, 'onDismissed');
    await touch('Deux');
    expect(screen).toHavePathname('/item/Deux');

    // Neither of the two: the screen of the second is growing over the page.
    await moveTo(1);
    await tell(below, 'onAppear');
    await wait(1_000);
    expectNothing();

    await endOpening();
    await startReturn();
    await runBack();
    expect(settling()).toEqual(['Deux']);
  });

  test.each([
    ['still runs', [0, 0.3, 0.6], [0.8, 1]],
    ['is at its end, the screen still flying', [0, 0.6, 1], []],
  ])('the next card touched while the progress %s', async (_, before, after) => {
    await show();
    await open('Un');
    const { top } = screens();
    await startReturn();
    await moveTo(...before);
    await tell(top, 'onDismissed');
    await touch('Deux');
    expect(screen).toHavePathname('/item/Deux');

    await moveTo(...after);
    await wait(1_000);

    expectNothing();
  });

  test('a touch that was kept, which opens by a push', async () => {
    await show();
    await open('Un');
    await startReturn();
    await touch('Deux');
    await runBack();
    await endReturn();
    await wait(movements.ring.duration);
    expect(screen).toHavePathname('/item/Deux');
    expect(grownScreens()).toEqual(['/item/Un']);

    await endOpening();
    await startReturn();
    await runBack();
    await endReturn();

    expectNothing();
  });

  test('a card whose link has gone, or changed: iOS closes the screen to the middle', async () => {
    await show();
    await open('Trois');
    await act(async () => takeLinkAway());
    await startReturn();
    await runBack();
    await endReturn();

    expect(button('Trois')).toBeTruthy();
    expectNothing();
  });

  test.each([
    ['still runs', [0, 0.3, 0.6], [0.8, 0.95, 1]],
    ['is at its end, the screen still flying', [0, 0.6, 1], []],
  ])('a card whose link goes while the progress %s', async (_, before, after) => {
    await show();
    await open('Trois');
    await startReturn();
    await moveTo(...before);

    await act(async () => takeLinkAway());
    await moveTo(...after);
    await wait(1_000);

    expectNothing();
  });

  test('a card once iOS reduces motion, its screen open', async () => {
    await show();
    await open('Un');
    await act(async () =>
      jest.mocked(AccessibilityInfo.addEventListener).mock.calls.forEach(([type, listener]) => {
        if (type === 'reduceMotionChanged') {
          (listener as (reduced: boolean) => void)(true);
        }
      }),
    );
    await startReturn();
    await runBack();
    await endReturn();
    expectNothing();

    // Nor what it then opens, by a push.
    await open('Un');
    await startReturn();
    await runBack();
    await endReturn();
    expect(grownScreens()).toEqual(['/item/Un']);
    expectNothing();
  });

  test('a page found again without iOS telling of any movement, then covered', async () => {
    await show();
    await open('Un');
    await act(async () => router.back());
    await wait(5_000);

    const [page] = screen.root!.queryAll((node) => node.type === 'RNSScreen');
    await tell(page!, 'onWillAppear');
    await runBack();
    await tell(page!, 'onAppear');

    expectNothing();
  });
});

describe('VoiceOver is on the card again', () => {
  /** The labels of the views VoiceOver was sent to. */
  const focused = () =>
    jest
      .mocked(AccessibilityInfo.sendAccessibilityEvent)
      .mock.calls.filter(([, event]) => event === 'focus')
      // React Native's jest setup draws a view by a component: its instance holds its props.
      .map(([view]) => (view as unknown as { props: ViewProps }).props.accessibilityLabel);

  beforeEach(() => {
    jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
  });

  test('once iOS tells the end, and never on the outline', async () => {
    await show();
    await open('Un');
    await startReturn();
    await runBack();
    expect(focused()).toEqual([]);
    expect(ring()[0]!.props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    });
    expect(screen.queryByTestId('landing-ring')).toBeNull();

    await endReturn();
    await wait(0);

    expect(focused()).toEqual(['Un']);
  });

  test('not once the next card is touched', async () => {
    await show();
    await open('Un');
    const { below, top } = screens();
    await startReturn();
    await runBack();
    await tell(top, 'onDismissed');
    await touch('Deux');
    await tell(below, 'onAppear');
    await wait(50);

    expect(focused()).toEqual([]);
  });
});
