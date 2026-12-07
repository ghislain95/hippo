import { ActivityIndicator, Pressable, View } from 'react-native';

import { menuTexts } from '@/features/fiche/texts';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { SettingsSection } from './SettingsSection';
import { exportProgressText, exportTexts } from './texts';
import { useExport } from './useExport';

/**
 * « Export » (RG-91, RG-92, settings design D6; mockups S2, S5): « Exporter en Markdown », the
 * progress of its download, greyed offline with « Disponible avec le réseau ».
 */
export function ExportSection() {
  const theme = useTheme();
  const { state, start } = useExport();
  const offline = useSyncSelector((s) => s.kind === 'offline');
  const running = state.kind === 'running';
  const disabled = offline || running;
  const label = running ? exportProgressText(state.bytesWritten) : exportTexts.action;
  return (
    <SettingsSection title={exportTexts.title} footnote={exportTexts.footnote}>
      <View testID="export-row">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled, busy: running }}
          accessibilityHint={offline && !running ? menuTexts.needsNetwork : undefined}
          disabled={disabled}
          onPress={start}
          style={({ pressed }) => ({
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing.sm,
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.lg,
            paddingVertical: theme.spacing.md,
            backgroundColor: pressed ? theme.colors.border : undefined,
          })}
        >
          {running ? <ActivityIndicator color={theme.colors.textMuted} /> : null}
          <ThemedText color={disabled ? 'textMuted' : 'accent'} style={{ flexShrink: 1 }}>
            {label}
          </ThemedText>
        </Pressable>
        {offline && !running ? (
          <ThemedText
            size="caption"
            color="textMuted"
            style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.md }}
          >
            {menuTexts.needsNetwork}
          </ThemedText>
        ) : null}
      </View>
    </SettingsSection>
  );
}
