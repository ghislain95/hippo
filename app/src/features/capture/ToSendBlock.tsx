import { StyleSheet, View } from 'react-native';

import { useCapturesToSend } from '@/features/offline/useCaptures';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { toSendTexts } from './texts';
import { ToSendLine } from './ToSendLine';

/**
 * « À envoyer » (C5, C6, RG-06): the captures whose item the copy does not hold yet, in the order
 * they were made; absent without any. In no search, filter nor count.
 */
export function ToSendBlock() {
  const theme = useTheme();
  const captures = useCapturesToSend().value ?? [];
  if (captures.length === 0) {
    return null;
  }
  return (
    <View
      testID="to-send"
      style={[
        styles.block,
        {
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <View
        style={[
          styles.header,
          {
            gap: theme.spacing.sm,
            paddingHorizontal: theme.spacing.lg,
            paddingTop: theme.spacing.md,
          },
        ]}
      >
        <Icon name="arrow.up" />
        <ThemedText
          size="caption"
          weight="semibold"
          color="textMuted"
          accessibilityRole="header"
          style={styles.title}
        >
          {`${toSendTexts.title} · ${captures.length}`}
        </ThemedText>
      </View>
      {captures.map((capture, index) => (
        <ToSendLine key={capture.clientId} capture={capture} first={index === 0} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  title: {
    flexShrink: 1,
  },
});
