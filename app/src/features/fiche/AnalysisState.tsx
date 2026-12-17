import { StyleSheet, View } from 'react-native';

import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { AnalysisActionKey, AnalysisStateView } from './notices';

type Props = {
  state: AnalysisStateView;
  /**
   * « Relancer cette nuit » and « Analyser maintenant · plein tarif » of a failed item; the second
   * alone of one that waits for the night.
   */
  onAction: (key: AnalysisActionKey) => void;
};

const icons: Record<AnalysisStateView['key'], IconName> = {
  linkOnly: 'nosign',
  private: 'lock.fill',
  extracted: 'moon',
  queued: 'hourglass',
  submitted: 'moon',
  failed: 'exclamationmark.triangle',
};

/**
 * Why an item has no fiche, or that its analysis failed (G3, G4), with the buttons of a public
 * item failed or waiting for the night: disabled offline with their reason (RG-12, RG-33, RG-35,
 * RG-36).
 */
export function AnalysisState({ state, onAction }: Props) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.state,
        {
          gap: theme.spacing.sm,
          padding: theme.spacing.lg,
          borderRadius: theme.radius.card,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <View style={[styles.row, { gap: theme.spacing.sm }]}>
        <Icon
          name={icons[state.key]}
          size="body"
          color={state.key === 'failed' ? 'danger' : 'textMuted'}
        />
        <ThemedText weight="semibold" style={styles.text}>
          {state.title}
        </ThemedText>
      </View>
      {state.lines.map((line) => (
        <ThemedText key={line} size="callout" color="textMuted">
          {line}
        </ThemedText>
      ))}
      {state.actions.map((action) => (
        <View key={action.key} style={{ gap: theme.spacing.xxs }}>
          <Button
            label={action.title}
            kind={action.key === 'retry' ? 'primary' : 'secondary'}
            disabled={action.disabled}
            onPress={() => onAction(action.key)}
          />
          {action.note === null ? null : (
            <ThemedText size="caption" color="textMuted" style={styles.centred}>
              {action.note}
            </ThemedText>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  state: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  text: {
    flex: 1,
  },
  centred: {
    textAlign: 'center',
  },
});
