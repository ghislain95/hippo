import { Pressable, View } from 'react-native';

import { menuTexts } from '@/features/fiche/texts';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { SettingsIcon } from './SettingsIcon';
import { RowWords, useRowStyle } from './SettingsRow';
import { exportProgressText, exportTexts } from './texts';
import { UnfoldedNote } from './UnfoldingRow';
import { useExport } from './useExport';

/**
 * « Exporter en Markdown » (RG-91, RG-92, settings design D6; mockups S2, S5), the progress of its download,
 * greyed offline with « Disponible avec le réseau ».
 */
export function ExportRow() {
  const theme = useTheme();
  const row = useRowStyle();
  const { state, start } = useExport();
  const offline = useSyncSelector((s) => s.kind === 'offline');
  const running = state.kind === 'running';
  const disabled = offline || running;
  const label = running ? exportProgressText(state.bytesWritten) : exportTexts.action;
  return (
    <View testID="export-row">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled, busy: running }}
        accessibilityHint={offline && !running ? menuTexts.needsNetwork : undefined}
        disabled={disabled}
        onPress={start}
        style={({ pressed }) => [
          row,
          { backgroundColor: pressed ? theme.colors.border : undefined },
        ]}
      >
        <SettingsIcon icon="square.and.arrow.up" colour="Bleu" busy={running} />
        <RowWords>
          <ThemedText color={disabled ? 'textMuted' : 'text'}>{label}</ThemedText>
        </RowWords>
      </Pressable>
      <Fold testID="export-note" open={offline && !running}>
        <UnfoldedNote>{menuTexts.needsNetwork}</UnfoldedNote>
      </Fold>
      <UnfoldedNote>{exportTexts.footnote}</UnfoldedNote>
    </View>
  );
}
