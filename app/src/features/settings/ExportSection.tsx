import { View } from 'react-native';

import { menuTexts } from '@/features/fiche/texts';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { Fold } from '@/ui/motion/Fold';
import { RowGroup } from '@/ui/RowGroup';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { SettingsAction } from './SettingsAction';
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
  return (
    <RowGroup title={exportTexts.title} footnote={exportTexts.footnote}>
      <View testID="export-row">
        <SettingsAction
          icon="square.and.arrow.up"
          label={running ? exportProgressText(state.bytesWritten) : exportTexts.action}
          busy={running}
          disabled={offline || running}
          hint={offline && !running ? menuTexts.needsNetwork : undefined}
          onPress={start}
        />
        <Fold testID="export-note" open={offline && !running}>
          <ThemedText
            size="caption"
            color="textMuted"
            style={{ paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.md }}
          >
            {menuTexts.needsNetwork}
          </ThemedText>
        </Fold>
      </View>
    </RowGroup>
  );
}
