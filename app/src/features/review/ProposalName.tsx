import { useState, type Ref } from 'react';
import { StyleSheet, TextInput, View, type ViewInstance } from 'react-native';

import { oneLine } from '@/features/classification/names';
import { Button } from '@/ui/Button';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useAnnounced } from '@/ui/useAnnounced';

import { proposalRenamePrompt } from './proposalRename';
import { proposalTexts } from './texts';
import type { ProposalRef } from './treated';

type Props = {
  proposal: ProposalRef;
  /** A write waits. */
  disabled: boolean;
  /** Accepts the proposal under this name; why it cannot be, said here. */
  onAccept: (typed: string) => Promise<string | null>;
  onCancel: () => void;
  /** All of it: its field and what is under it, to be seen over the keyboard. */
  block: Ref<ViewInstance>;
  /** It is laid out, or grew by an error: it is to be seen whole again. */
  onLaidOut: () => void;
};

/**
 * The name of a proposal as it is changed on its card (RG-72, news-screens design D6), with what is done of
 * it right under it, over the keyboard. What is typed stays whatever the server answers.
 */
export function ProposalName({ proposal, disabled, onAccept, onCancel, block, onLaidOut }: Props) {
  const theme = useTheme();
  const [typed, setTyped] = useState(() => oneLine(proposal.name));
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  useAnnounced(error);
  const { message } = proposalRenamePrompt(proposal);
  const accept = async () => {
    if (!disabled) {
      setError(await onAccept(typed));
    }
  };
  return (
    <View ref={block} onLayout={onLaidOut} style={{ gap: theme.spacing.sm }}>
      <TextInput
        testID="proposal-name"
        accessibilityLabel={proposalTexts.name[proposal.kind]}
        accessibilityHint={error ?? undefined}
        value={typed}
        onChangeText={(text) => {
          setTyped(text);
          setError(null);
        }}
        onSubmitEditing={() => void accept()}
        // The keyboard stays: a name refused is changed at once.
        submitBehavior="submit"
        autoFocus
        // The name typed is the one wanted, not the word iOS would put in its place.
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="done"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.field,
          {
            minHeight: theme.sizes.target,
            paddingHorizontal: theme.spacing.md,
            paddingVertical: theme.spacing.sm,
            borderRadius: theme.radius.control,
            borderColor: focused ? theme.colors.text : theme.colors.border,
            backgroundColor: theme.colors.background,
            color: theme.colors.text,
            fontFamily: theme.fonts.title,
            fontSize: theme.titleSizes.subheading,
          },
        ]}
      />
      {error === null ? null : (
        <ThemedText size="caption" color="danger">
          {error}
        </ThemedText>
      )}
      {message === undefined ? null : (
        <ThemedText size="caption" color="textMuted">
          {message}
        </ThemedText>
      )}
      <View style={[styles.buttons, { gap: theme.spacing.sm }]}>
        <Button
          label={proposalTexts.cancel}
          kind="secondary"
          fill="grow"
          disabled={disabled}
          onPress={onCancel}
        />
        <Button
          label={proposalTexts.accept}
          accessibilityLabel={proposalTexts.acceptName}
          fill="grow"
          disabled={disabled}
          onPress={() => void accept()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    borderWidth: 1.5,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
