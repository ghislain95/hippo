import { StyleSheet, View } from 'react-native';

import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { FicheText } from './FicheText';

type Props = {
  items: readonly string[];
};

/** How much a warning tints its box: under `MAX_TINT`, its text keeps its contrast. */
const WARNING_TINT = 0.1;

/** The warnings of a tip (H1): each text in its own warning-tinted box, in its order. */
export function WarningList({ items }: Props) {
  const theme = useTheme();
  const background = tint(theme.colors.warning, theme.colors.surface, WARNING_TINT);
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {items.map((item, index) => (
        <View
          key={index}
          testID="fiche-warning"
          style={[
            styles.box,
            {
              gap: theme.spacing.md,
              paddingVertical: theme.spacing.md,
              paddingHorizontal: theme.spacing.lg,
              borderRadius: theme.radius.card,
              backgroundColor: background,
            },
          ]}
        >
          <Icon name="exclamationmark.triangle.fill" size="callout" color="warning" />
          <View style={styles.text}>
            <FicheText text={item} size="callout" />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  text: {
    flex: 1,
  },
});
