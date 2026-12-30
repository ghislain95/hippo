import { StyleSheet, View } from 'react-native';

import { useCapturesToSend } from '@/features/offline/useCaptures';
import { Icon } from '@/ui/Icon';
import { Fold } from '@/ui/motion/Fold';
import { FoldRows } from '@/ui/motion/FoldRows';
import { RaisedGroup } from '@/ui/RaisedGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { toSendTexts } from './texts';
import { ToSendLine } from './ToSendLine';

/** How far the shadow of the block goes, in points. */
const SHADOW = 16;

/**
 * « À envoyer » (C5, C6, RG-06): the captures whose item the copy does not hold yet, in the order
 * they were made; absent without any. In no search, filter nor count.
 */
export function ToSendBlock() {
  const theme = useTheme();
  const captures = useCapturesToSend().value;
  // Until the queue is read: what waits already is then simply there.
  if (captures === undefined) {
    return null;
  }
  return (
    <Fold testID="to-send-fold" open={captures.length > 0} gap={theme.spacing.lg} bleed={SHADOW}>
      <RaisedGroup testID="to-send">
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
        <FoldRows>
          {captures.map((capture, index) => (
            <ToSendLine key={capture.clientId} capture={capture} first={index === 0} />
          ))}
        </FoldRows>
      </RaisedGroup>
    </Fold>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  title: {
    flexShrink: 1,
  },
});
