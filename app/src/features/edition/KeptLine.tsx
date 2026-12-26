import { useRouter } from 'expo-router';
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

type Props = {
  story: EditionStory;
  kept: Kept;
};

/** An event whose article is in the library, or about to be (RG-125): its state, and its item. */
export function KeptLine({ story, kept }: Props) {
  const theme = useTheme();
  const router = useRouter();
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const { title, detail, itemId } = keptView(kept, { offline });

  return (
    <KeepBox order={2}>
      <KeepText label={detail === null ? title : `${title}, ${detail}`}>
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
