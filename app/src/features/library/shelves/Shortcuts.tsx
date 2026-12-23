import { StyleSheet, View } from 'react-native';

import { rowLabel } from '@/features/classification/tree/labels';
import { scopeTitle } from '@/features/library/scope';
import { Icon, type IconName } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';
import { Pressable } from '@/ui/motion/Pressable';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import type { ShortcutKind } from './useShelves';

const shortcuts: { kind: ShortcutKind; icon: IconName }[] = [
  { kind: 'toRead', icon: 'book' },
  { kind: 'inProgress', icon: 'clock' },
  { kind: 'pinned', icon: 'pin' },
  { kind: 'unsorted', icon: 'tray' },
];

type Props = {
  counts: Record<ShortcutKind, number>;
  onOpen: (kind: ShortcutKind) => void;
};

/**
 * « À lire », « En cours », « Épinglés » and « À trier », each with the number of items of its list
 * (RG-131): side by side, one per line at the accessibility text sizes.
 */
export function Shortcuts({ counts, onOpen }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  return (
    <View
      testID="shortcuts"
      style={{ flexDirection: large ? 'column' : 'row', gap: theme.spacing.sm }}
    >
      {shortcuts.map(({ kind, icon }) => {
        const name = scopeTitle({ kind });
        return (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={rowLabel([name, itemCount(counts[kind])])}
            onPress={() => onOpen(kind)}
            style={({ pressed }) => [
              large ? null : styles.side,
              styles.shortcut,
              {
                gap: theme.spacing.xs,
                minHeight: theme.sizes.shortcut,
                paddingVertical: theme.spacing.sm,
                paddingHorizontal: large ? theme.spacing.lg : theme.spacing.sm,
                borderRadius: theme.radius.card,
                backgroundColor: pressed ? theme.colors.border : theme.colors.surface,
              },
            ]}
          >
            <View style={[styles.number, { gap: theme.spacing.xs }]}>
              <Icon name={icon} size="body" color="accent" />
              <ThemedText weight="bold">{String(counts[kind])}</ThemedText>
            </View>
            <ThemedText size="caption">{name}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  side: {
    flexBasis: 0,
    flexGrow: 1,
  },
  shortcut: {
    justifyContent: 'center',
  },
  number: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
