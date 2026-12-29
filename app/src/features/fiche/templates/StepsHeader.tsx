import { StyleSheet, View } from 'react-native';

import { tint } from '@/ui/colour';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { STROKE_ROOM } from '@/ui/motion/stroke';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { usePillRadius } from '@/ui/usePillRadius';

import { stepModeTexts, templateTexts } from '../texts';
import { SectionTitle } from './SectionTitle';

type Props = {
  /** « Pas à pas », or « Reprendre à l'étape N ». */
  label: string;
  /** What VoiceOver says of « Pas à pas », which the fiche already has at its top. */
  openLabel: string;
  /** Null when there is no step left to follow: the title is alone. */
  onOpen: (() => void) | null;
};

/** « Étapes », with « Pas à pas » beside it: a pill, its touch area 44 points high. */
export function StepsHeader({ label, openLabel, onOpen }: Props) {
  const theme = useTheme();
  const borderRadius = usePillRadius();
  return (
    <View style={[styles.header, { gap: theme.spacing.sm }]}>
      {/* As much above the title as its stroke takes under it: the pill stays level with it. */}
      <View style={{ paddingTop: STROKE_ROOM }}>
        <SectionTitle title={templateTexts.steps} />
      </View>
      {onOpen === null ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label === stepModeTexts.open ? openLabel : label}
          onPress={onOpen}
          drop={null}
          style={[styles.button, { minHeight: theme.sizes.target }]}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.pill,
                {
                  gap: theme.spacing.xs,
                  paddingVertical: theme.spacing.xs,
                  paddingHorizontal: theme.spacing.md,
                  borderRadius,
                  backgroundColor: pressed
                    ? theme.colors.border
                    : tint(theme.colors.accent, theme.colors.surface),
                },
              ]}
            >
              <Icon name="play.fill" size="caption" color="accent" />
              <ThemedText size="callout" weight="semibold" color="accent" style={styles.label}>
                {label}
              </ThemedText>
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  button: {
    justifyContent: 'center',
    maxWidth: '100%',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    flexShrink: 1,
  },
});
