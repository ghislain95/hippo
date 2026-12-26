import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { BarAction } from '@/ui/glass/BarAction';
import { FloatingBar } from '@/ui/glass/FloatingBar';
import { Glass } from '@/ui/glass/Glass';
import { useBarControlSize } from '@/ui/glass/measures';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useToastRoom } from '@/ui/Toast';

import type { CardAction } from './cardActions';
import type { Acting } from './useActing';

type Props = Pick<Acting, 'counts'> & {
  /** Its places, in order (`cardActions`). */
  actions: readonly CardAction[];
  onPress: (one: CardAction) => void;
  /** Down, under the last card, which has nothing to keep. */
  gone?: boolean;
  /** Its screen is the one shown (`useSeen`): a message then stands above the bar. */
  seen: boolean;
  /**
   * Its height (`useBarHeight`): the screen leaves as much free under its content. Not told at the
   * accessibility text sizes, where nothing covers the card.
   */
  height: number;
  onHeight: (height: number) => void;
};

/**
 * The actions of the event in front (RG-122, news-cards design D7): in one pill of glass that floats at
 * the bottom of its screen; at the accessibility text sizes, where four words do not hold, one button
 * under the other, for the end of its card. The bar decides nothing: what cannot be done says why.
 */
export function ActionBar({
  actions,
  counts,
  onPress,
  gone = false,
  seen,
  height,
  onHeight,
}: Props) {
  const large = useAccessibilityTextSize();
  const radius = useBarControlSize() / 2;
  useToastRoom(seen && !gone && !large ? height : 0);

  if (large) {
    return (
      <View>
        {actions.map((one) => (
          <Button
            key={one.place}
            kind="secondary"
            icon={one.icon}
            label={one.word}
            colour={one.colour}
            selected={one.done}
            accessibilityLabel={one.label}
            accessibilityHint={one.hint}
            onPress={() => onPress(one)}
          />
        ))}
      </View>
    );
  }
  return (
    <FloatingBar testID="action-bar" onHeight={onHeight} gone={gone}>
      <Glass radius={radius} style={styles.bar}>
        {actions.map((one) => (
          <BarAction
            key={one.place}
            icon={one.icon}
            word={one.word}
            colour={one.colour}
            done={one.done}
            label={one.label}
            hint={one.hint}
            count={counts[one.place] ?? 0}
            onPress={() => onPress(one)}
          />
        ))}
      </Glass>
    </FloatingBar>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'stretch',
    flex: 1,
    flexDirection: 'row',
  },
});
