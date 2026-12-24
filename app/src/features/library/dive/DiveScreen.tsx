import { Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { useWindowDimensions, type FlatList, type ListRenderItemInfo } from 'react-native';
import Animated from 'react-native-reanimated';

import { useOpenLibrary } from '@/features/library/openLibrary';
import { CopyGate } from '@/features/offline/CopyGate';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useBarTitles } from '@/ui/largeTitle';
import { useFollowedList } from '@/ui/motion/scroll';
import { usePassed } from '@/ui/motion/usePassed';
import { Screen } from '@/ui/Screen';
import { StateMessage } from '@/ui/StateMessage';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useNow } from '@/ui/useNow';

import { DiveBar } from './DiveBar';
import { DiveBottom } from './DiveBottom';
import { DiveScene } from './DiveScene';
import { DiveStopView } from './DiveStopView';
import { DiveWater } from './DiveWater';
import type { Depth } from './light';
import { partsOf, placesOf, reachedAt } from './places';
import { useJump } from './useJump';
import { useNight } from './useNight';
import { useStops, type ShownStop } from './useStops';

/** How far before its end the screen is at its bottom, in points. */
const ASLEEP_BEFORE = 40;

const NO_LIGHT: Depth[] = [];

const keyOf = ({ stop }: ShownStop) => stop.key;

/**
 * « Plonger » (RG-152): the memory from the most recent to the oldest, a stop by period, on the water
 * of the surface. Without anything to show, a page like the others says why.
 */
export function DiveScreen() {
  const now = useNow();
  const { value, unavailable } = useStops(now);
  const gate = useCopyGate(unavailable);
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
    // Until the copy answers, the water alone.
    return (
      <DiveWater>
        <DiveBar now={now} />
      </DiveWater>
    );
  }
  return (
    // Another list, at its top, when iOS goes to an accessibility size or comes back from it: a list
    // keeps the heights that it has measured, before those that it is given.
    <Stops
      key={free ? 'measured' : 'known'}
      stops={value.stops}
      oldestMs={value.oldestMs}
      now={now}
      free={free}
    />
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

  const night = useNight(distance, places?.light ?? NO_LIGHT);
  const { toStop, toSurface, style, follows } = useJump(listRef, {
    stops: shown,
    bar,
    places,
    distance,
    night,
  });
  // The mascot falls asleep a little before the very end: a finger may stop short of it.
  const arrived = usePassed(
    distance,
    places === null ? Number.POSITIVE_INFINITY : places.bottom.y - ASLEEP_BEFORE,
  );

  const renderStop = useCallback(
    ({ item, index }: ListRenderItemInfo<ShownStop>) => {
      const known = places?.stops[index];
      return (
        <DiveStopView
          stop={item.stop}
          entries={item.entries}
          height={known?.height}
          parts={known === undefined ? undefined : parts}
          open={open}
        />
      );
    },
    [places, parts, open],
  );

  return (
    <DiveWater night={places === null ? undefined : night.style} leaping={style}>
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
            onSurface={toSurface}
          />
        }
      />
    </DiveWater>
  );
}
