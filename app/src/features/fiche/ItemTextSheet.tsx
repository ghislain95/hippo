import { Stack } from 'expo-router';
import type { ReactNode, Ref } from 'react';
import { TextInput, View, type TextInputInstance } from 'react-native';

import { CopyGate } from '@/features/offline/CopyGate';
import { HeaderButton } from '@/ui/HeaderButton';
import { SheetScroll } from '@/ui/SheetScroll';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { GONE, textSheetTexts } from './texts';
import type { ItemText } from './useItemText';

type Props = {
  /** Of the sheet, and the label of its field. */
  title: string;
  sheet: ItemText;
  /** Its text cannot be saved as it is. */
  refused?: boolean;
  /** To give the field the focus, or to place its cursor. */
  field?: Ref<TextInputInstance>;
  /** Its height never changes, and a longer text scrolls inside: what is under it stays in sight. */
  still?: boolean;
  /** Under the field. */
  children: ReactNode;
};

/** A field and what is under it, between « Annuler » and « Enregistrer » (`useItemText`). */
export function ItemTextSheet({
  title,
  sheet,
  refused = false,
  field,
  still = false,
  children,
}: Props) {
  const theme = useTheme();
  const height = theme.sizes.target * 4;
  return (
    <>
      <Stack.Screen
        options={{
          title,
          // A swipe down would drop the changes without asking.
          gestureEnabled: !sheet.dirty,
          headerLeft: () => (
            <HeaderButton
              label={textSheetTexts.cancel}
              disabled={sheet.keeping}
              onPress={sheet.cancel}
            />
          ),
          headerRight: () => (
            <HeaderButton
              label={textSheetTexts.save}
              bold
              disabled={!sheet.ready || sheet.keeping || sheet.gone || refused}
              onPress={sheet.save}
            />
          ),
        }}
      />
      <SheetScroll testID="item-text">
        {sheet.unavailable ? <CopyGate gate="unavailable" /> : null}
        {sheet.gone ? <ThemedText color="textMuted">{GONE}</ThemedText> : null}
        {sheet.ready ? (
          <View style={{ gap: theme.spacing.md }}>
            <TextInput
              ref={field}
              accessibilityLabel={title}
              value={sheet.text}
              onChangeText={sheet.setText}
              editable={!sheet.keeping}
              multiline
              autoFocus
              textAlignVertical="top"
              style={{
                minHeight: height,
                maxHeight: still ? height : undefined,
                padding: theme.spacing.md,
                borderRadius: theme.radius.control,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
                color: theme.colors.text,
                fontSize: theme.textSizes.body,
              }}
            />
            {children}
          </View>
        ) : null}
      </SheetScroll>
    </>
  );
}
