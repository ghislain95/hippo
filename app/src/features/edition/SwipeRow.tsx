import type { ReactNode } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { StoryAction } from './storyActions';
import { useSwipe, type SwipeSide } from './useSwipe';

/** The icon grows once the release would do the action. */
const SMALL = 0.85;
const LARGE = 1.15;

type Props = {
  /** The action of each side (`actionFor`); null where the side does nothing. */
  actions: Record<SwipeSide, StoryAction | null>;
  reducedMotion: boolean;
  /** Released beyond a third: resolves whether it was done. */
  onSwiped: (action: StoryAction) => Promise<boolean>;
  /** The line, opaque: the action of a side shows under it as it moves. */
  children: ReactNode;
  /** The hairline above it. */
  first: boolean;
};

/**
 * A line of the edition that swipes (RG-134, edition-redesign design D8): under it, the colour, the
 * icon and the word of the action of the side it goes to; released beyond a third of its width, it
 * does it. Decorative for VoiceOver, which reaches the same actions on the line itself.
 */
export function SwipeRow({ actions, reducedMotion, onSwiped, children, first }: Props) {
  const theme = useTheme();
  const swipe = useSwipe({
    enabled: { right: actions.right !== null, left: actions.left !== null },
    leaves: (side) => actions[side]?.key === 'dismiss',
    reducedMotion,
    onSwiped: (side) => {
      const action = actions[side];
      return action === null ? Promise.resolve(false) : onSwiped(action);
    },
  });
  const shown = swipe.side === null ? null : actions[swipe.side];
  const third = swipe.width / 3;

  return (
    <View
      testID="swipe-row"
      collapsable={false}
      {...swipe.handlers}
      style={[
        styles.row,
        {
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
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
          <ThemedText weight="semibold" style={{ color: theme.onAccent }}>
            {shown.word}
          </ThemedText>
        </View>
      )}
      <Animated.View
        style={{
          backgroundColor: theme.colors.surface,
          transform: [{ translateX: swipe.offset }],
        }}
      >
        {children}
      </Animated.View>
    </View>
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
