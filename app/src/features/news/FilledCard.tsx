import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { InkPattern } from '@/ui/art/InkPattern';
import { categoryPattern } from '@/ui/art/patternOf';
import type { CategoryFill } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Entrance } from '@/ui/motion/Entrance';
import { Pressable } from '@/ui/motion/Pressable';
import { useGivingWay } from '@/ui/motion/useGivingWay';
import { useShadow } from '@/ui/relief';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import type { Look } from './looks';

type Props = {
  testID: string;
  /** What its curves are drawn from. */
  id: number;
  symbol: Look['symbol'];
  colours: CategoryFill;
  name: string;
  caption: string;
  /** What needs a look, with its symbol: its colour would not be read on this surface. */
  alert?: string | null;
  /** The start of its words. */
  words?: string | null;
  /** What VoiceOver reads of it. */
  label: string;
  onPress: () => void;
  /** Its place in the page, from 0. */
  order: number;
  /** What it holds that answers by itself. */
  children?: ReactNode;
};

/**
 * What the watch follows, as a card in its colour under its curves of ink (news-screens design D3). The
 * button that opens it is as large as the card and under all it writes, which takes no touch: what it holds
 * is beside it for VoiceOver, not in it.
 */
export function FilledCard({
  testID,
  id,
  symbol,
  colours: { fill, on, curves },
  name,
  caption,
  alert = null,
  words = null,
  label,
  onPress,
  order,
  children,
}: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const [pressed, setPressed] = useState(false);
  const pattern = categoryPattern(id);
  /** Its curves grow with a card higher than the frame they are made for, at the largest text sizes. */
  const [curvesScale, setCurvesScale] = useState(1);
  const shadow = useShadow('card', pressed);
  const size = useGivingWay(pressed);
  const colour = { color: on };
  return (
    <Entrance order={order}>
      <Animated.View
        testID={testID}
        onLayout={({ nativeEvent }) =>
          setCurvesScale(Math.max(1, nativeEvent.layout.height / pattern.frame.height))
        }
        style={[
          { borderRadius: theme.radius.card, backgroundColor: fill, opacity: pressed ? 0.8 : 1 },
          shadow,
          size,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          givesWay={false}
          drop={on}
          style={[
            StyleSheet.absoluteFill,
            styles.button,
            { minHeight: theme.sizes.target, borderRadius: theme.radius.card },
          ]}
        >
          <InkPattern {...pattern} on={curves} scale={curvesScale} />
        </Pressable>
        <View pointerEvents="box-none" style={{ gap: theme.spacing.sm, padding: theme.spacing.lg }}>
          <View pointerEvents="none" style={{ gap: theme.spacing.xxs }}>
            <View style={[styles.head, { gap: theme.spacing.md }]}>
              {large ? null : <Icon name={symbol} size="subheading" tintColor={on} />}
              <Title
                testID="news-name"
                // A heading would be cut inside a word, as at the top of its page (`PageTitle`).
                size={large ? 'body' : 'heading'}
                accessible={false}
                style={[styles.name, colour]}
              >
                {name}
              </Title>
              {large ? null : <Icon name="chevron.right" tintColor={on} />}
            </View>
            <ThemedText size="caption" weight="semibold" accessible={false} style={colour}>
              {caption}
            </ThemedText>
            {alert === null ? null : (
              <View style={[styles.head, { gap: theme.spacing.xs }]}>
                <Icon name="exclamationmark.triangle" tintColor={on} />
                <ThemedText
                  size="caption"
                  weight="semibold"
                  accessible={false}
                  style={[styles.name, colour]}
                >
                  {alert}
                </ThemedText>
              </View>
            )}
            {words === null ? null : (
              <ThemedText size="caption" numberOfLines={1} accessible={false} style={colour}>
                {words}
              </ThemedText>
            )}
          </View>
          {children}
        </View>
      </Animated.View>
    </Entrance>
  );
}

const styles = StyleSheet.create({
  button: {
    overflow: 'hidden',
  },
  head: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  name: {
    flex: 1,
  },
});
