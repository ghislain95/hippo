import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { rowLabel } from '@/features/classification/tree/labels';
import { scopeTitle } from '@/features/library/scope';
import { Icon, type IconName } from '@/ui/Icon';
import { itemCount } from '@/ui/itemCount';
import { Pressable } from '@/ui/motion/Pressable';
import { RollingNumber } from '@/ui/motion/RollingNumber';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { shortcutColumns } from './shortcutColumns';
import type { ShortcutKind } from './useShelves';

const shortcuts: { kind: ShortcutKind; icon: IconName }[] = [
  { kind: 'toRead', icon: 'book' },
  { kind: 'inProgress', icon: 'circle.lefthalf.filled' },
  { kind: 'pinned', icon: 'pin' },
  { kind: 'unsorted', icon: 'tray' },
];

type Props = {
  counts: Record<ShortcutKind, number>;
  onOpen: (kind: ShortcutKind) => void;
};

/**
 * « À lire », « En cours », « Épinglés » and « À trier », each with the number of items of its list
 * (RG-131): side by side, two by two where a name has no room, one per line at the accessibility text
 * sizes.
 */
export function Shortcuts({ counts, onOpen }: Props) {
  const theme = useTheme();
  const large = useAccessibilityTextSize();
  const { width, fontScale } = useWindowDimensions();
  const twoByTwo = !large && shortcutColumns(width, fontScale) === 2;
  return (
    <View
      // Drawn anew when it turns from lines to a row: its places kept the widths of the text of the
      // accessibility sizes, and two of the four went off the screen (seen on the simulator).
      key={large ? 'lines' : 'row'}
      testID="shortcuts"
      style={[
        twoByTwo ? styles.wrapped : null,
        { flexDirection: large ? 'column' : 'row', gap: theme.spacing.sm },
      ]}
    >
      {shortcuts.map(({ kind, icon }) => {
        const name = scopeTitle({ kind });
        return (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={rowLabel([name, itemCount(counts[kind])])}
            onPress={() => onOpen(kind)}
            raised="row"
            style={({ pressed }) => [
              large ? null : twoByTwo ? styles.half : styles.fourth,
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
              <RollingNumber weight="bold" value={counts[kind]} />
            </View>
            <ThemedText size="caption">{name}</ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapped: {
    flexWrap: 'wrap',
  },
  fourth: {
    flexBasis: 0,
    flexGrow: 1,
  },
  // With the gap, a third one does not fit: it goes to the next line.
  half: {
    flexBasis: '45%',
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
