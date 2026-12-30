import { StyleSheet, View } from 'react-native';

import { WaitWave } from '@/ui/art/WaitWave';
import { FoldRows } from '@/ui/motion/FoldRows';
import { Turned } from '@/ui/motion/Turned';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { CHECKING, serverSaid } from './texts';
import type { ServerHealth } from './useHealth';

type Props = {
  status: ServerHealth;
  /** How wide the place of its dot is, in points: that of the icons of the rows around it. */
  column?: number;
};

/** Whether the Hippo server answers, as a row with a dot. */
export function ServerStatus({ status, column }: Props) {
  const theme = useTheme();
  const line = [styles.line, { gap: theme.spacing.md }];
  const answer = (of: 'success' | 'error') => (
    <View key={of} style={line}>
      <View style={[styles.mark, { width: column }]}>
        <View
          style={{
            width: theme.sizes.dot,
            height: theme.sizes.dot,
            borderRadius: theme.radius.pill,
            backgroundColor: theme.colors[of === 'error' ? 'danger' : 'success'],
          }}
        />
      </View>
      <ThemedText color={of === 'error' ? 'danger' : 'text'} style={styles.words}>
        {serverSaid[of].whole}
      </ThemedText>
    </View>
  );
  return (
    <View
      accessible
      accessibilityRole={status === 'error' ? 'alert' : undefined}
      style={[
        styles.row,
        {
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
        },
      ]}
    >
      {/* The answer takes the place of the wait. */}
      <FoldRows>
        {status === 'pending' ? (
          <View key="pending" style={line}>
            <View style={[styles.mark, { width: column }]}>
              <WaitWave size="small" colour={theme.colors.textMuted} />
            </View>
            <ThemedText color="textMuted" style={styles.words}>
              {CHECKING}
            </ThemedText>
          </View>
        ) : (
          answer(status)
        )}
      </FoldRows>
    </View>
  );
}

/** The same in one word, for the end of a row; the sign of a wait until the server answers. */
export function ServerReach({ status }: Pick<Props, 'status'>) {
  const theme = useTheme();
  return (
    <Turned face={status}>
      {status === 'pending' ? (
        <WaitWave size="small" colour={theme.colors.textMuted} testID="server-wait" />
      ) : (
        <ThemedText
          accessibilityRole={status === 'error' ? 'alert' : undefined}
          color={status === 'error' ? 'danger' : 'textMuted'}
        >
          {serverSaid[status].short}
        </ThemedText>
      )}
    </Turned>
  );
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'center',
  },
  line: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  mark: {
    alignItems: 'center',
  },
  words: {
    flexShrink: 1,
  },
});
