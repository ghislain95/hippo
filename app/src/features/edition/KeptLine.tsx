import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSyncSelector } from '@/features/offline/useSyncState';
import { Icon } from '@/ui/Icon';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { isKeptHere, keptView, type Kept } from './keep';
import { KeepBox } from './KeepBox';
import { KeepText } from './KeepText';
import { RowAction } from './RowAction';
import type { EditionStory } from './stories';
import { controlLabel, keepTexts } from './texts';
import { useFocusOnShown } from './useFocusOnShown';
import { useUndoKeep } from './useUndoKeep';

type Props = {
  story: EditionStory;
  kept: Kept;
  /** « Garder » has just been pressed. */
  focused: boolean;
  /** Called once it is drawn: the same function at each render. */
  onShown: () => void;
  /** « Annuler » is pressed; false once it has failed. */
  onUndo: (undoing: boolean) => void;
};

/** An event whose article is in the library, or about to be (RG-125): its state, and its item. */
export function KeptLine({ story, kept, focused, onShown, onUndo }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const { undo, undoing } = useUndoKeep();
  // Not a state: a second press may come before the next drawing.
  const pressed = useRef(false);
  const text = useFocusOnShown(focused, onShown);
  const { title, detail, itemId, canUndo } = keptView(kept, { offline });

  const press = async () => {
    if (pressed.current) {
      return;
    }
    pressed.current = true;
    onUndo(true);
    if (!(await undo(kept.page.url))) {
      onUndo(false);
    }
    pressed.current = false;
  };

  return (
    <KeepBox>
      <KeepText ref={text} label={detail === null ? title : `${title}, ${detail}`}>
        <View style={[styles.title, { gap: theme.spacing.xs }]}>
          <Icon
            name={isKeptHere(kept) ? 'bookmark.fill' : 'checkmark'}
            size="callout"
            color="success"
          />
          <ThemedText size="callout" weight="semibold" color="success" style={styles.titleText}>
            {title}
          </ThemedText>
        </View>
        {detail === null ? null : (
          <ThemedText size="caption" color="textMuted">
            {detail}
          </ThemedText>
        )}
      </KeepText>
      {canUndo || undoing ? (
        <RowAction
          label={keepTexts.undo}
          accessibilityLabel={controlLabel(keepTexts.undo, story)}
          disabled={undoing}
          onPress={() => void press()}
        />
      ) : null}
      {itemId === null ? null : (
        <RowAction
          label={keepTexts.open}
          accessibilityLabel={controlLabel(keepTexts.open, story)}
          onPress={() => router.navigate({ pathname: '/item/[id]', params: { id: itemId } })}
        />
      )}
    </KeepBox>
  );
}

const styles = StyleSheet.create({
  title: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  titleText: {
    flexShrink: 1,
  },
});
