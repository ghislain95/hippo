import { StyleSheet, View } from 'react-native';

import { categoryColour, markedCard } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Entrance } from '@/ui/motion/Entrance';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { Title } from '@/ui/Title';

import type { Look } from './looks';
import { newsTexts, spoken } from './texts';

type Props = {
  look: Look;
  name: string;
  /** Sources that tell what it is about. */
  examples: string[];
  disabled: boolean;
  onPress: () => void;
  order: number;
};

/** A topic Hippo proposes (news-screens design D3): a pale card edged in its colour, that opens its sheet. */
export function ProposedCard({ look, name, examples, disabled, onPress, order }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const colour = categoryColour(look.colour, theme.scheme, theme.colors.accent);
  const { ground, edge } = markedCard(colour, theme.colors.surface);
  return (
    <Entrance order={order} style={large ? styles.alone : styles.pair}>
      <Pressable
        testID="proposed-card"
        accessibilityRole="button"
        accessibilityLabel={spoken(name, ...examples)}
        accessibilityHint={newsTexts.proposedHint}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        raised="card"
        style={({ pressed }) => [
          styles.card,
          {
            gap: theme.spacing.xs,
            minHeight: theme.sizes.target,
            padding: theme.spacing.md,
            borderRadius: theme.radius.card,
            borderColor: edge,
            backgroundColor: pressed ? theme.colors.border : ground,
          },
        ]}
      >
        <View style={styles.head}>
          {large ? null : <Icon name={look.symbol} size="body" tintColor={colour} />}
          <Icon name="plus" size="body" color={disabled ? 'textMuted' : 'accent'} />
        </View>
        <Title testID="news-name" size="body" color={disabled ? 'textMuted' : 'text'}>
          {name}
        </Title>
        {examples.length === 0 ? null : (
          <ThemedText size="caption" color="textMuted">
            {examples.join(', ')}
          </ThemedText>
        )}
      </Pressable>
    </Entrance>
  );
}

const styles = StyleSheet.create({
  // Two on a line, whatever the width: the gap between them is less than what is left.
  pair: {
    flexBasis: '45%',
    flexGrow: 1,
  },
  alone: {
    flexBasis: '100%',
  },
  card: {
    flexGrow: 1,
    borderWidth: StyleSheet.hairlineWidth,
  },
  head: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
