import { useHeaderHeight } from 'expo-router/react-navigation';
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewInstance } from 'react-native';

import { INK_LINE } from '@/ui/art/InkLine';
import { ChoiceSegment, type SegmentOption } from '@/ui/ChoiceSegment';
import { Fold } from '@/ui/motion/Fold';
import { MakesWay, type WayMade } from '@/ui/motion/MakesWay';
import { Notice } from '@/ui/Notice';
import { stateIcons } from '@/ui/stateIcons';
import { useTheme } from '@/ui/theme/useTheme';

import type { CardTab } from './cardState';
import { cardTexts } from './cardTexts';

const TABS: readonly SegmentOption<CardTab>[] = [
  { value: 'place', label: cardTexts.placeTab },
  { value: 'look', label: cardTexts.lookTab },
];

/** The height of a line, in sizes of its text, as iOS draws it. */
const LINE = 1.2;

/** Two measures of the same layout may differ by less, in points. */
const SAME = 0.5;

/** Tells the height of a view before iOS draws it: what is under it follows in the same image. */
function useMeasured(onHeight: (height: number) => void): RefObject<ViewInstance | null> {
  const view = useRef<ViewInstance>(null);
  useLayoutEffect(() => {
    const height = view.current?.getBoundingClientRect().height ?? 0;
    if (height > 0) {
      onHeight(height);
    }
  });
  return view;
}

/**
 * The height of the header, and what it tells it to: until it is laid out, nearly what it is known to be,
 * so that the list does not jump then. Two measures of the same one do not draw the card again.
 */
export function useCardHeaderHeight(): [height: number, onHeight: (height: number) => void] {
  const { spacing, sizes, textSizes } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const barHeight = useHeaderHeight();
  const [told, setTold] = useState<number | null>(null);
  const line = (size: number) => LINE * size * fontScale;
  // Its path and its name, its description, the line about the AI, the ink line.
  const known =
    barHeight +
    spacing.xs +
    Math.max(line(textSizes.callout) + sizes.target, sizes.row) +
    sizes.target +
    line(textSizes.caption) +
    2 * spacing.sm +
    (INK_LINE.height * width) / INK_LINE.width;
  const onHeight = useCallback(
    (height: number) =>
      setTold((now) => (now !== null && Math.abs(now - height) < SAME ? now : height)),
    [],
  );
  return [told ?? known, onHeight];
}

type OverProps = {
  /** The coloured header (`CardHeader`). */
  children: ReactNode;
  /** The tabs and the list are over it: it is neither read nor touched. */
  covered: boolean;
  onHeight: (height: number) => void;
};

/**
 * The header where it stays over the list (category-card design D7). It never moves: its fields, under the
 * native bar, would be veiled by iOS, and stay so once back (seen on the simulator, iOS 27).
 */
export function StillHeader({ children, covered, onHeight }: OverProps) {
  const header = useMeasured(onHeight);
  return (
    <View
      ref={header}
      testID="card-over"
      collapsable={false}
      accessibilityElementsHidden={covered}
      pointerEvents={covered ? 'none' : 'auto'}
      onLayout={({ nativeEvent }) => onHeight(nativeEvent.layout.height)}
      style={styles.over}
    >
      {children}
    </View>
  );
}

type PanelProps = {
  /** The tabs, then the list. */
  children: ReactNode;
  headerHeight: number;
  /** A place is looked for: it goes up over the header, to the bar. */
  searches: boolean;
};

/**
 * The tabs and the list, under the header or, while a place is looked for, over it: on the colour of the
 * page, they cover it up to the native bar. Nothing is mounted again, the keyboard stays.
 */
export function CardPanel({ children, headerHeight, searches }: PanelProps) {
  const { colors } = useTheme();
  const barHeight = useHeaderHeight();
  const up = headerHeight - barHeight;
  const [told, setTold] = useState<{ searches: boolean; way: WayMade | null }>({
    searches,
    way: null,
  });
  if (told.searches !== searches) {
    setTold({ searches, way: { from: searches ? up : -up } });
  }
  return (
    <MakesWay
      testID="card-panel"
      way={told.way}
      pace="makeWay"
      style={[
        styles.panel,
        { top: searches ? barHeight : headerHeight, backgroundColor: colors.background },
      ]}
    >
      {children}
    </MakesWay>
  );
}

type TabsProps = {
  tab: CardTab;
  onTab: (tab: CardTab) => void;
  offline: boolean;
  proposed: boolean;
  /** A place is looked for: the notice leaves its room to what is found. */
  searches: boolean;
  /** How high its notice is; told only while there is one. */
  onNoticeHeight: (height: number) => void;
};

/**
 * The two tabs of the card, and one notice under them, so that the header keeps its height (design D4):
 * that there is no network, who proposed the category and what accepts it.
 */
export function CardTabs({ tab, onTab, offline, proposed, searches, onNoticeHeight }: TabsProps) {
  const { spacing } = useTheme();
  const said = [offline ? cardTexts.offline : null, proposed ? cardTexts.proposal : null]
    .filter((text) => text !== null)
    .join(' ');
  return (
    <View testID="card-tabs">
      <View
        style={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.xs,
          paddingBottom: spacing.md,
        }}
      >
        <ChoiceSegment
          label={cardTexts.tabs}
          options={TABS}
          selected={tab}
          onChange={onTab}
          track="soft"
        />
      </View>
      <Fold open={said !== ''}>
        {/* At once for a search: the list slides by its height then (`useCardList`). */}
        {searches ? null : (
          <View
            testID="card-notice"
            onLayout={({ nativeEvent }) => onNoticeHeight(nativeEvent.layout.height)}
            style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}
          >
            <Notice icon={offline ? stateIcons.noAnswer : 'sparkles'} text={said} />
          </View>
        )}
      </Fold>
    </View>
  );
}

const styles = StyleSheet.create({
  over: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  panel: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
});
