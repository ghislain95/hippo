import { View } from 'react-native';

import { CreationRow } from '@/ui/CreationRow';
import { FormSection } from '@/ui/FormSection';
import { Fold } from '@/ui/motion/Fold';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { createLabel, filingTexts } from '../filingTexts';
import { WritePending } from '../WritePending';
import type { Creation } from './useCreation';

type Props = {
  creation: Creation;
  /** Opens the card of a new category; undefined for another kind. */
  onNewCategory?: () => void;
  /** The sheet writes: no card opens over it. */
  disabled: boolean;
};

/**
 * Under what the field finds, what creates the rest (filing-sheet design D5): « Créer « … » », which opens
 * the card of a category, and creates a type at once.
 */
export function CreationBlock({ creation, onNewCategory, disabled }: Props) {
  const theme = useTheme();
  const { name, offered, canCreate, create, offline, waits } = creation;
  if (onNewCategory !== undefined && name !== '') {
    return (
      <FormSection>
        <CreationRow label={createLabel(name)} first disabled={disabled} onPress={onNewCategory} />
      </FormSection>
    );
  }
  if (!offered) {
    return null;
  }
  return (
    <View style={{ gap: theme.spacing.sm }}>
      <FormSection footnote={filingTexts.typeRead}>
        <CreationRow label={createLabel(name)} first disabled={!canCreate} onPress={create} />
      </FormSection>
      <View style={{ marginHorizontal: theme.spacing.lg }}>
        <Fold open={offline}>
          <ThemedText size="callout">{filingTexts.offline}</ThemedText>
        </Fold>
        <Fold open={waits}>
          <WritePending pending={waits} />
        </Fold>
      </View>
    </View>
  );
}
