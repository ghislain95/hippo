import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { CreationRow } from '@/ui/CreationRow';
import { FormSection } from '@/ui/FormSection';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useFocusWhen } from '@/ui/useFocusWhen';

import { createLabel, filingTexts } from '../filingTexts';
import { WritePending } from '../WritePending';
import { PlaceChips } from './PlaceChips';
import type { Creation } from './useCreation';

type Props = { creation: Creation };

/**
 * Under what the field finds, what creates the rest (filing-sheet design D5): « Créer « … » », which asks
 * where for a category and creates a type at once.
 */
export function CreationBlock({ creation }: Props) {
  const theme = useTheme();
  if (!creation.offered) {
    return null;
  }
  if (creation.open) {
    return <Where creation={creation} />;
  }
  const { name, ofType, canCreate, create, ask } = creation;
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <FormSection footnote={ofType ? filingTexts.typeRead : undefined}>
        <CreationRow
          label={createLabel(name)}
          first
          disabled={!canCreate}
          onPress={ofType ? create : ask}
        />
      </FormSection>
      {ofType ? (
        <View style={{ marginHorizontal: theme.spacing.lg }}>
          <State creation={creation} />
        </View>
      ) : null}
    </View>
  );
}

/** « Où la mettre ? »: the place, then the button that creates the category there. */
function Where({ creation }: Props) {
  const theme = useTheme();
  const { name, asked, where, disabled, canCreate, create, pick, openElsewhere } = creation;
  // The row that asked for it is gone. There at once, it leaves VoiceOver in the field.
  const title = useFocusWhen(asked);
  const aside = { marginHorizontal: theme.spacing.lg };
  return (
    <View
      testID="creation-block"
      style={{
        gap: theme.spacing.sm,
        paddingVertical: theme.spacing.lg,
        borderRadius: theme.radius.control,
        backgroundColor: theme.colors.surface,
      }}
    >
      <View ref={title} accessible accessibilityRole="header" style={aside}>
        <ThemedText weight="semibold">{filingTexts.where}</ThemedText>
      </View>
      <PlaceChips where={where} disabled={disabled} onPick={pick} onElsewhere={openElsewhere} />
      <View style={[aside, { gap: theme.spacing.sm }]}>
        <ThemedText size="caption" color="textMuted">
          {filingTexts.categoryRead}
        </ThemedText>
        <State creation={creation} />
        <Button
          label={createLabel(name)}
          icon="plus"
          disabled={!canCreate || where.chosen === undefined}
          onPress={create}
        />
      </View>
    </View>
  );
}

/** What the server does to a creation: it is waited for, or out of reach. */
function State({ creation: { waits, offline } }: Props) {
  return (
    <>
      {offline ? <ThemedText size="callout">{filingTexts.offline}</ThemedText> : null}
      <WritePending pending={waits} />
    </>
  );
}
