import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { menuTexts } from '@/features/fiche/texts';
import type { GestureAction, GestureKind } from '@/features/offline/useGestures';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { RowGroup } from '@/ui/RowGroup';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import {
  gestureNames,
  gestureTexts,
  PENDING_LABEL,
  PENDING_VALUE,
  type GestureSide,
} from './texts';
import { useShownGestures } from './useShownGestures';

type Props<K extends GestureKind> = { kind: K };

/**
 * « Gestes de l'édition » (RG-134, edition-redesign design D13) or « Gestes de « À lire » »
 * (RG-137, reading-gestures design D5): what each swipe does, as the copy holds it, each side
 * opening its choice; greyed offline, or when the copy cannot be read, where it cannot be changed.
 */
export function GesturesSection<K extends GestureKind>({ kind }: Props<K>) {
  const theme = useTheme();
  const router = useRouter();
  const gestures = useShownGestures(kind);
  const names: Readonly<Record<GestureAction<K>, string>> = gestureNames[kind];
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const sides: GestureSide[] = ['right', 'left'];
  const known = gestures !== 'unknown';
  // An unknown setting first: going back online does not make it known.
  const why = known ? (offline ? menuTexts.needsNetwork : null) : gestureTexts.unknown;
  return (
    <View testID={`gestures-${kind}`}>
      <RowGroup title={gestureTexts.title[kind]} footnote={gestureTexts.note[kind]}>
        {sides.map((side) => (
          <SettingsValueRow
            key={side}
            label={gestureTexts.side[side]}
            value={gestures === null || gestures === 'unknown' ? null : names[gestures[side]]}
            disabledBecause={why}
            onPress={() => router.navigate({ pathname: '/gesture-side', params: { kind, side } })}
          />
        ))}
        {why === null ? null : (
          <ThemedText
            testID={known ? 'gestures-offline' : 'gestures-unknown'}
            size="caption"
            color="textMuted"
            style={{ paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md }}
          >
            {why}
          </ThemedText>
        )}
      </RowGroup>
    </View>
  );
}

type SettingsValueRowProps = {
  label: string;
  /** Its value; null until it is read, or when it cannot be. */
  value: string | null;
  /** Why it cannot be changed now; null when it can. */
  disabledBecause: string | null;
  onPress: () => void;
};

/** A row of Réglages that names a choice, its value and a chevron, opening the choice's sheet. */
export function SettingsValueRow({
  label,
  value,
  disabledBecause,
  onPress,
}: SettingsValueRowProps) {
  const disabled = disabledBecause !== null;
  const theme = useTheme();
  // At the accessibility sizes, the chevron goes: the value wraps under the name, never cut.
  const large = useAccessibilityTextSize();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} : ${value ?? PENDING_LABEL}`}
      accessibilityHint={disabledBecause ?? undefined}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          columnGap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          backgroundColor: pressed ? theme.colors.border : undefined,
        },
      ]}
    >
      <ThemedText color={disabled ? 'textMuted' : 'text'} style={styles.label}>
        {label}
      </ThemedText>
      <View style={[styles.value, { columnGap: theme.spacing.sm }]}>
        <ThemedText color="textMuted">{value ?? PENDING_VALUE}</ThemedText>
        {large ? null : <Icon name="chevron.right" />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  label: {
    flexShrink: 1,
  },
  value: {
    alignItems: 'center',
    flexDirection: 'row',
    marginLeft: 'auto',
  },
});
