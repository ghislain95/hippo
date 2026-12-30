import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutRectangle,
} from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, type IconName } from './Icon';
import { transitionOf } from './motion/movements';
import { ThemedText } from './ThemedText';
import { useAccessibilityTextSize } from './textScale';
import type { ColorName } from './theme/theme';
import { useTheme } from './theme/useTheme';
import { useReducedMotion } from './useReducedMotion';

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
  /** Before the label, decorative. */
  icon?: IconName;
};

type Props<T extends string> = {
  /** What VoiceOver calls the group of tabs. */
  label: string;
  options: readonly SegmentOption<T>[];
  selected: T;
  onChange: (value: T) => void;
  /** Muted, and does nothing (a capture being kept). */
  disabled?: boolean;
  /** The track, that of a choice on a surface by default: on the page itself, `soft` is seen. */
  track?: ColorName;
};

const sliding = transitionOf('move', 'transform');

/**
 * A segmented choice drawn by the app (settings design D7): one button per option, the chosen one
 * selected; side by side, one under the other at the accessibility text sizes, or as soon as a
 * label would take two lines (« Automatique » above the large standard sizes): never cut. The plate of
 * the chosen one slides from one to another, under them all (fluid-changes design D4).
 */
export function ChoiceSegment<T extends string>({
  label,
  options,
  selected,
  onChange,
  disabled = false,
  track = 'background',
}: Props<T>) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  // The text size at which a label wrapped side by side; another size tries side by side again.
  const [wrappedAt, setWrappedAt] = useState<number | null>(null);
  const stacked = useAccessibilityTextSize() || wrappedAt === fontScale;
  const reducedMotion = useReducedMotion();
  const [places, setPlaces] = useState<Partial<Record<T, LayoutRectangle>>>({});
  // Until iOS has laid out every option, the chosen one draws the plate itself.
  const all = options.map(({ value }) => places[value]);
  const place = all.includes(undefined) ? undefined : places[selected];
  const plate = {
    borderRadius: theme.radius.control - theme.spacing.xxs,
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
  };
  return (
    <View
      testID="choice-segment"
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={[
        styles.track,
        {
          flexDirection: stacked ? 'column' : 'row',
          gap: theme.spacing.xxs,
          padding: theme.spacing.xxs,
          borderRadius: theme.radius.control,
          backgroundColor: theme.colors[track],
        },
      ]}
    >
      {place === undefined ? null : (
        <Animated.View
          // Options laid out anew (another text size): another plate, at its place without sliding.
          key={all.map((one) => one && [one.x, one.y, one.width, one.height].join()).join(';')}
          testID="choice-plate"
          pointerEvents="none"
          style={[
            styles.plate,
            plate,
            { width: place.width, height: place.height },
            { transform: [{ translateX: place.x }, { translateY: place.y }] },
            reducedMotion ? null : sliding,
          ]}
        />
      )}
      {options.map(({ value, label, icon }) => {
        const chosen = value === selected;
        return (
          <Pressable
            key={value}
            accessibilityRole="tab"
            accessibilityState={{ selected: chosen, disabled }}
            disabled={disabled}
            onLayout={({ nativeEvent: { layout } }) =>
              setPlaces((before) => ({ ...before, [value]: layout }))
            }
            onPress={() => {
              if (!chosen) {
                onChange(value);
              }
            }}
            style={({ pressed }) => [
              styles.segment,
              icon !== undefined && [styles.withIcon, { gap: theme.spacing.xs }],
              {
                flexBasis: stacked ? undefined : 0,
                minHeight: theme.sizes.target,
                paddingHorizontal: theme.spacing.xs,
                paddingVertical: theme.spacing.sm,
                opacity: pressed && !chosen ? 0.6 : 1,
              },
              chosen && place === undefined && plate,
            ]}
          >
            {icon === undefined ? null : (
              <Icon name={icon} size="callout" color={disabled ? 'textMuted' : 'text'} />
            )}
            <ThemedText
              size="callout"
              weight={chosen ? 'semibold' : 'regular'}
              color={disabled ? 'textMuted' : 'text'}
              style={[styles.label, icon !== undefined && styles.labelWithIcon]}
              onTextLayout={({ nativeEvent }) => {
                if (!stacked && nativeEvent.lines.length > 1) {
                  setWrappedAt(fontScale);
                }
              }}
            >
              {label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    alignItems: 'stretch',
  },
  plate: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    // Chosen or not, or its label would move by as much.
    borderColor: 'transparent',
    borderWidth: StyleSheet.hairlineWidth,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  withIcon: {
    flexDirection: 'row',
  },
  label: {
    textAlign: 'center',
  },
  labelWithIcon: {
    flexShrink: 1,
  },
});
