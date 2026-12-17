import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { useTheme } from '@/ui/theme/useTheme';

import { capitalised } from './names';
import { addedText, listTexts } from './texts';
import { useShoppingGestures } from './useShoppingGestures';

/** The field at the top of the list: what is validated is a line, and the next one can be typed. */
export function ShoppingField() {
  const theme = useTheme();
  const make = useShoppingGestures();
  const [text, setText] = useState('');

  const add = async () => {
    const name = text.trim();
    setText('');
    if (name === '') {
      return;
    }
    if (await make({ kind: 'addLine', name })) {
      AccessibilityInfo.announceForAccessibility(addedText(capitalised(name)));
    } else {
      // Given back, unless the next one is already being typed.
      setText((current) => (current === '' ? name : current));
    }
  };

  return (
    <View
      style={[
        styles.field,
        {
          gap: theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          borderRadius: theme.radius.card,
          backgroundColor: theme.colors.surface,
        },
      ]}
    >
      <Icon name="plus" size="body" color="accent" />
      <TextInput
        accessibilityLabel={listTexts.addLabel}
        placeholder={listTexts.add}
        placeholderTextColor={theme.colors.textMuted}
        value={text}
        onChangeText={setText}
        onSubmitEditing={() => void add()}
        // The keyboard stays for the next one.
        submitBehavior="submit"
        returnKeyType="done"
        style={[
          styles.input,
          {
            minHeight: theme.sizes.target,
            paddingVertical: theme.spacing.sm,
            color: theme.colors.text,
            fontSize: theme.textSizes.body,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  input: {
    flex: 1,
  },
});
