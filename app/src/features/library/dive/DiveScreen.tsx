import { Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { useWindowDimensions, type FlatList, type ListRenderItemInfo } from 'react-native';
import Animated from 'react-native-reanimated';

import { useOpenLibrary } from '@/features/library/openLibrary';
import { useSeen } from '@/features/navigation/useSeen';
import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useBarHeight } from '@/ui/glass/measures';
import { useBarTitles } from '@/ui/largeTitle';
import { Entrance } from '@/ui/motion/Entrance';
import { EntranceScope } from '@/ui/motion/EntranceScope';
import { useFollowedList, useScrollPosition } from '@/ui/motion/scroll';
import { useCarried } from '@/ui/motion/useCarried';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { useWithoutTabs } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useNow } from '@/ui/useNow';
import { useStillWhileOpening } from '@/ui/useStillWhileOpening';

import { DiveBar } from './DiveBar';
import { DiveBottom } from './DiveBottom';
import { DiveScene } from './DiveScene';
import { DiveStopView } from './DiveStopView';
import { DiveWater } from './DiveWater';
import type { Depth } from './light';
import { partsOf, placesOf, reachedAt } from './places';
import { SurfaceButton } from './SurfaceButton';
import { useArrived } from './useArrived';
import { useJump } from './useJump';
import { useLight } from './useLight';
import { useStops, type ShownStop } from './useStops';

const NO_LIGHT: Depth[] = [];

const keyOf = ({ stop }: ShownStop) => stop.key;

/**
 * « Plonger » (RG-152): the memory from the most recent to the oldest, a stop by period, on the water
 * of the surface. Without anything to show, a page like the others says why.
 */
export function DiveScreen() {
  const now = useNow();
  const { value, unavailable } = useStillWhileOpening(useStops(now));
  const gate = useCopyGate(unavailable);
  // One reads here, whatever it then shows. Under a fiche too: closing, it gives the tabs back at once.
  useWithoutTabs(useSeen({ under: 'item/[id]' }));
  const free = useAccessibilityTextSize();

  if (gate !== 'content' && gate !== 'blank') {
    return (
      <Page>
        <CopyGate gate={gate} />
      </Page>
    );
  }
  if (gate === 'content' && value?.stops.length === 0) {
    return (
      <Page>
        <StateMessage
          icon="water.waves"
          title="Rien au fond pour l'instant."
          text="Tes éléments arrivent ici une fois leur fiche écrite."
        />
      </Page>
    );
  }
  if (value === undefined || value.oldestMs === null || value.stops.length === 0) {
    return <Surface now={now} free={free} />;
  }
  return (
    // Another list, at its top, when iOS goes to an accessibility size or comes back from it: a list
    // keeps the heights that it has measured, before those that it is given.
    <EntranceScope key={free ? 'measured' : 'known'}>
      <Stops stops={value.stops} oldestMs={value.oldestMs} now={now} free={free} />
    </EntranceScope>
  );
}

/** A page like the others: its bar takes back the colours of the theme, that the water had changed. */
function Page({ children }: { children: ReactNode }) {
  const { headerTitleStyle } = useBarTitles();
  return (
    <>
      <Stack.Screen
        options={{
          title: 'Plonger',
          headerTitleStyle,
          headerTintColor: undefined,
          headerUserInterfaceStyle: undefined,
          unstable_headerRightItems: undefined,
          scrollEdgeEffects: { top: 'automatic' },
        }}
      />
      <Screen>{children}</Screen>
    </>
  );
}

/** Until the copy answers, the water alone, as the page will have it at its top. */
function Surface({ now, free }: Pick<Props, 'now' | 'free'>) {
  const distance = useScrollPosition();
  const light = useLight(distance, NO_LIGHT);
  const { way } = useCarried(distance);
  return (
    <DiveWater light={light} carried={way} plain={free}>
      <DiveBar now={now} />
    </DiveWater>
  );
}

type Props = {
  stops: ShownStop[];
  oldestMs: number;
  now: number;
  /** At the accessibility sizes, each height is that of its text, and nothing is known in advance. */
  free: boolean;
};

/**
 * The list of the stops, and what follows it under it: the line, the mascot, the night, the title of the
 * bar. It is not the first view of its screen: iOS sets no margin, the height of the bar is in its
 * content, and its top is 0 (design D2).
 */
function Stops({ stops, oldestMs, now, free }: Props) {
  const { width, height, fontScale } = useWindowDimensions();
  const bar = useHeaderHeight();
  const open = useOpenLibrary();
  const listRef = useRef<FlatList<ShownStop>>(null);
  const { ref, followed } = useFollowedList(listRef);
  const { distance } = followed;

  const shown = useMemo(() => stops.map(({ stop }) => stop), [stops]);
  const parts = useMemo(() => partsOf(width, fontScale), [width, fontScale]);
  const places = useMemo(
    () => (free ? null : placesOf(shown, { width, height }, fontScale, bar)),
    [free, shown, width, height, fontScale, bar],
  );
  const reached = useMemo(
    () => (places === null ? [] : reachedAt(places, fontScale)),
    [places, fontScale],
  );

  const light = useLight(distance, places?.light ?? NO_LIGHT);
  const { way, stream } = useCarried(distance);
  const { toStop, toSurface, style, follows } = useJump(listRef, {
    stops: shown,
    bar,
    places,
    distance,
    light,
    stream,
  });
  const arrived = useArrived(distance, places);
  const [floating, onFloating] = useBarHeight();

  const renderStop = useCallback(
    ({ item, index }: ListRenderItemInfo<ShownStop>) => {
      const known = places?.stops[index];
      return (
        <Entrance order={index}>
          <DiveStopView
            stop={item.stop}
            entries={item.entries}
            height={known?.height}
            parts={known === undefined ? undefined : parts}
            open={open}
          />
        </Entrance>
      );
    },
    [places, parts, open],
  );

  return (
    <DiveWater
      light={light}
      carried={way}
      plain={places === null}
      leaping={style}
      over={
        places === null ? null : (
          <SurfaceButton
            places={places}
            bar={bar}
            distance={distance}
            height={floating}
            onHeight={onFloating}
            onPress={toSurface}
          />
        )
      }
    >
      <DiveScene
        stops={shown}
        now={now}
        followed={followed}
        bar={bar}
        places={places}
        reached={reached}
        arrived={arrived}
        toStop={toStop}
        toSurface={toSurface}
      />
      <Animated.FlatList
        ref={ref}
        testID="dive-list"
        data={stops}
        keyExtractor={keyOf}
        renderItem={renderStop}
        getItemLayout={
          places === null
            ? undefined
            : (_, index) => {
                const { y, height: length } = places.stops[index] ?? places.bottom;
                return { index, length, offset: bar + y };
              }
        }
        initialNumToRender={2}
        windowSize={7}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: bar }}
        indicatorStyle="white"
        {...follows}
        ListFooterComponent={
          <DiveBottom
            oldestMs={oldestMs}
            now={now}
            height={height - bar}
            places={places}
            arrived={arrived}
            floating={floating}
            onSurface={toSurface}
          />
        }
      />
    </DiveWater>
  );
}
