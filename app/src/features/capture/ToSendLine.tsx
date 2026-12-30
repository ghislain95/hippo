import * as Clipboard from 'expo-clipboard';
import {
  AccessibilityInfo,
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  StyleSheet,
  View,
} from 'react-native';

import type { CaptureToSend } from '@/features/offline/captures';
import { useCaptureActions } from '@/features/offline/useCaptures';
import { Icon } from '@/ui/Icon';
import { FoldRows } from '@/ui/motion/FoldRows';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import { kindIcons } from './kindIcons';
import { captureTexts, choicesOf, contentOf, stateText, toSendTexts } from './texts';

type Props = {
  capture: CaptureToSend;
  /** The first line of the block, without a line above it. */
  first: boolean;
};

/**
 * One capture to send (C5 to C7): its form, what it holds and its state. It opens nothing: touched,
 * it offers to copy its link or its text, and to remove it.
 */
export function ToSendLine({ capture, first }: Props) {
  const theme = useTheme();
  const { removeCapture } = useCaptureActions();
  // Cut at the standard text sizes only, as the title of a card; its label has it whole.
  const uncut = useAccessibilityTextSize();
  const { title, copy, removable } = choicesOf(capture);
  const content = contentOf(capture);
  const state = stateText(capture);
  // The caption of an image starts with its form.
  const label = [capture.kind === 'image' ? null : captureTexts[capture.kind], content, state]
    .filter((part) => part !== null)
    .join(', ');
  const refused = capture.state.kind === 'refused';
  const touchable = copy !== null || removable;

  const offer = () => {
    const choices: { label: string; choose: () => void }[] = [];
    if (copy !== null) {
      choices.push({ label: copy.label, choose: () => copyText(copy.text) });
    }
    if (removable) {
      choices.push({
        label: toSendTexts.remove,
        // Answers false when its sending has started meanwhile: the line then says « Envoi… ».
        choose: () =>
          void removeCapture(capture.clientId).catch(() =>
            Alert.alert(toSendTexts.notRemoved, toSendTexts.notRemovedMessage),
          ),
      });
    }
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title,
        options: [...choices.map(({ label }) => label), toSendTexts.cancel],
        cancelButtonIndex: choices.length,
        destructiveButtonIndex: removable ? choices.length - 1 : undefined,
      },
      (index) => choices[index]?.choose(),
    );
  };

  return (
    <Pressable
      testID="to-send-line"
      accessibilityRole={touchable ? 'button' : 'text'}
      accessibilityLabel={label}
      disabled={!touchable}
      onPress={offer}
      style={({ pressed }) => [
        styles.line,
        {
          gap: theme.spacing.md,
          minHeight: theme.sizes.target,
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.border,
          backgroundColor: pressed ? theme.colors.border : undefined,
        },
      ]}
    >
      <Icon name={kindIcons[capture.kind]} size="body" />
      <View style={[styles.texts, { gap: theme.spacing.xxs }]}>
        <ThemedText numberOfLines={uncut ? undefined : 2}>{content}</ThemedText>
        {/* A state that gives its place to the next. */}
        <FoldRows gap={theme.spacing.xxs}>
          <View key={capture.state.kind} style={[styles.state, { gap: theme.spacing.xs }]}>
            {capture.state.kind === 'sending' ? (
              <ActivityIndicator size="small" color={theme.colors.textMuted} />
            ) : null}
            {capture.isPrivate ? (
              <Icon name="lock.fill" color={refused ? 'danger' : 'textMuted'} />
            ) : null}
            <ThemedText
              size="caption"
              color={refused ? 'danger' : 'textMuted'}
              style={styles.stateText}
            >
              {state}
            </ThemedText>
          </View>
        </FoldRows>
      </View>
    </Pressable>
  );
}

function copyText(text: string): void {
  Clipboard.setStringAsync(text)
    .then(() => AccessibilityInfo.announceForAccessibility(toSendTexts.copied))
    // Nothing was copied, and nothing is logged: the text is content (design D12).
    .catch(() => undefined);
}

const styles = StyleSheet.create({
  line: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  texts: {
    flex: 1,
  },
  state: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  stateText: {
    flexShrink: 1,
  },
});
