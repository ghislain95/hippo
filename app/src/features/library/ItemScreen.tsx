import { View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { CopyGate } from '@/features/offline/CopyGate';
import { getEntry, type ItemEntry } from '@/features/offline/queries';
import { useCopyGate } from '@/features/offline/useCopyGate';
import { useCopyQuery } from '@/features/offline/useCopyQuery';
import { CategoryDot } from '@/ui/CategoryDot';
import { Screen } from '@/ui/Screen';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { categoryPath, metaParts } from './itemText';
import { OpenOriginal } from './OpenOriginal';

type Props = {
  id: string;
};

/** A longer note is cut here: the fiche shows it whole (library design D9). */
export const NOTE_LIMIT = 20_000;

/**
 * What is known of an item, until its fiche (E5-04). It writes nothing: opening it is not opening
 * the fiche (RG-75).
 */
export function ItemScreen({ id }: Props) {
  const entry = useCopyQuery(['item', id], (db) => getEntry(db, id));
  const gate = useCopyGate(entry.unavailable);

  return (
    <Screen testID="item-screen">
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : entry.value ? (
        <KnownItem entry={entry.value} />
      ) : entry.settled ? (
        <ThemedText>Cet élément n&apos;est plus dans ta bibliothèque.</ThemedText>
      ) : null}
    </Screen>
  );
}

function KnownItem({ entry }: { entry: ItemEntry }) {
  const theme = useTheme();
  const { item, category } = entry;
  const path = categoryPath(category);
  return (
    <>
      <View style={{ gap: theme.spacing.sm }}>
        {category === null ? null : (
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: theme.spacing.sm }}>
            <CategoryDot colour={category.color} />
            <ThemedText size="caption" weight="semibold" style={{ flexShrink: 1 }}>
              {path}
            </ThemedText>
          </View>
        )}
        <ThemedText size="heading" weight="bold" accessibilityRole="header">
          {item.title}
        </ThemedText>
        <ThemedText size="callout" color="textMuted">
          {metaParts(item, entry.contentTypeName).join(' · ')}
        </ThemedText>
      </View>
      <ItemNote item={item} />
      {item.url === null ? null : <OpenOriginal url={item.url} />}
      <ThemedText size="caption" color="textMuted" style={{ textAlign: 'center' }}>
        La fiche arrive avec la prochaine version.
      </ThemedText>
    </>
  );
}

/** The capture note of an item, or the content of a note item, which is its text (RG-03). */
function ItemNote({ item }: { item: components['schemas']['Item'] }) {
  const theme = useTheme();
  const note = item.user_note?.trim() ? item.user_note : null;
  if (note === null) {
    return null;
  }
  const cut = note.length > NOTE_LIMIT;
  return (
    <View
      style={{
        gap: theme.spacing.xs,
        padding: theme.spacing.lg,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.surface,
      }}
    >
      {item.kind === 'note' ? null : (
        <ThemedText size="callout" weight="semibold" accessibilityRole="header">
          Note de capture
        </ThemedText>
      )}
      <ThemedText selectable>{cut ? cutText(note, NOTE_LIMIT) : note}</ThemedText>
      {cut ? (
        <ThemedText size="caption" color="textMuted">
          Texte coupé, la fiche l&apos;affichera en entier.
        </ThemedText>
      ) : null}
    </View>
  );
}

/** The start of a text, never in the middle of a surrogate pair. */
function cutText(text: string, limit: number): string {
  const last = text.charCodeAt(limit - 1);
  return text.slice(0, last >= 0xd800 && last <= 0xdbff ? limit - 1 : limit);
}
