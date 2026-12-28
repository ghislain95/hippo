import { StyleSheet, View } from 'react-native';

import { PlusButton } from '@/ui/PlusButton';
import { RowGroup } from '@/ui/RowGroup';
import { useTheme } from '@/ui/theme/useTheme';

type Props = {
  title: string;
  /** What the plus does, read by VoiceOver. */
  plus: string;
  disabled: boolean;
  onPress: () => void;
};

/** A title of the watch, as those of its groups, and at its right the plus that adds one under it. */
export function PlusHeading({ title, plus, disabled, onPress }: Props) {
  const theme = useTheme();
  return (
    <View testID="plus-heading" style={[styles.heading, { columnGap: theme.spacing.md }]}>
      <View style={styles.title}>
        <RowGroup title={title} />
      </View>
      <PlusButton label={plus} disabled={disabled} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  title: {
    flex: 1,
  },
});
