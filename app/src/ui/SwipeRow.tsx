import type { ReactNode, Ref } from 'react';
import { Animated, StyleSheet, View, type ViewInstance } from 'react-native';
import Reanimated from 'react-native-reanimated';

import { Icon, type IconName } from './Icon';
import { useGivingWay } from './motion/useGivingWay';
import { useShadow } from './relief';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';
import { useSwipe, type SwipeSide } from './useSwipe';

/** The icon grows once the release would do the action. */
const SMALL = 0.85;
const LARGE = 1.15;

/** What a side of a row does, as the swipe shows it under the row. */
export type SwipeAction = {
  /** Under the row while it is swiped. */
  word: string;
  icon: IconName;
  /** The background of the swipe. */
  colour: 'accent' | 'warning' | 'success' | 'textMuted';
  /**
   * The action takes the row out of its list: it slides out first, and comes back if not done. The room it
   * leaves is closed by its list alone (`FoldRows`, or a `Fold` around the only one), never here: it would
   * close twice.
   */
  leaves: boolean;
};

/**
 * `line`: a line on the page, hairline above unless `first`; `card`: a rounded card, raised above the page
 * at its place. While what it holds is `pressed`, it gives way for it (`givesWay` of `Pressable`), one level
 * lower: its shadow stays around it.
 */
export type SwipeShape = { kind: 'line'; first: boolean } | { kind: 'card'; pressed?: boolean };

type Props<A extends SwipeAction> = {
  /** The action of each side; null where the side does nothing. */
  actions: Record<SwipeSide, A | null>;
  reducedMotion: boolean;
  /** Released beyond a third: resolves whether it was done. */
  onSwiped: (action: A) => Promise<boolean>;
  /**
   * The row: the action of a side shows under it as it moves. A line is drawn in the colour of the
   * page here; a card draws its own surface and border, opaque.
   */
  children: ReactNode;
  shape: SwipeShape;
  /** The place of the row, which a swipe does not move. */
  ref?: Ref<ViewInstance>;
};

/**
 * A row that swipes (RG-134, RG-137; edition-redesign design D8, reading-gestures design D6): under
 * it, the colour, the icon and the word of the action of the side it goes to; released beyond a
 * third of its width, it does it. Decorative for VoiceOver, which reaches the same actions on the
 * row itself. A card is rounded both outside and on what moves, with no background of its own, so
 * that no square corner shows over the colour while it moves.
 */
export function SwipeRow<A extends SwipeAction>({
  actions,
  reducedMotion,
  onSwiped,
  children,
  shape,
  ref,
}: Props<A>) {
  const theme = useTheme();
  const swipe = useSwipe({
    enabled: { right: actions.right !== null, left: actions.left !== null },
    leaves: (side) => actions[side]?.leaves ?? false,
    reducedMotion,
    onSwiped: (side) => {
      const action = actions[side];
      return action === null ? Promise.resolve(false) : onSwiped(action);
    },
  });
  // Here, not on the card: this view clips, and would cut its shadow.
  const shadow = useShadow(
    shape.kind === 'card' ? 'card' : null,
    shape.kind === 'card' && shape.pressed,
  );
  const size = useGivingWay(shape.kind === 'card' ? (shape.pressed ?? false) : null);
  const shown = swipe.side === null ? null : actions[swipe.side];
  const third = swipe.width / 3;

  return (
    <Reanimated.View
      ref={ref}
      testID="swipe-row"
      collapsable={false}
      {...swipe.handlers}
      style={[
        styles.row,
        shadow,
        size,
        shape.kind === 'card'
          ? { borderRadius: theme.radius.card }
          : {
              borderTopWidth: shape.first ? 0 : StyleSheet.hairlineWidth,
              borderTopColor: theme.colors.border,
            },
      ]}
    >
      {shown === null || swipe.side === null ? null : (
        <View
          testID="swipe-background"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            StyleSheet.absoluteFill,
            styles.background,
            {
              gap: theme.spacing.sm,
              paddingHorizontal: theme.spacing.xl,
              backgroundColor: theme.colors[shown.colour],
              justifyContent: swipe.side === 'right' ? 'flex-start' : 'flex-end',
            },
          ]}
        >
          <Animated.View
            style={
              third === 0
                ? undefined
                : {
                    transform: [
                      {
                        scale: swipe.offset.interpolate({
                          inputRange: [-third - 1, -third, third, third + 1],
                          outputRange: [LARGE, SMALL, SMALL, LARGE],
                          extrapolate: 'clamp',
                        }),
                      },
                    ],
                  }
            }
          >
            <Icon name={shown.icon} size="body" tintColor={theme.onAccent} />
          </Animated.View>
          <ThemedText
            weight="semibold"
            // Over two lines it takes the whole width: against the edge the row uncovers.
            style={{ color: theme.onAccent, textAlign: swipe.side === 'right' ? 'left' : 'right' }}
          >
            {shown.word}
          </ThemedText>
        </View>
      )}
      <Animated.View
        testID="swipe-moving"
        style={[
          shape.kind === 'card'
            ? { borderRadius: theme.radius.card }
            : { backgroundColor: theme.colors.background },
          { transform: [{ translateX: swipe.offset }] },
        ]}
      >
        {children}
      </Animated.View>
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    overflow: 'hidden',
  },
  background: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
