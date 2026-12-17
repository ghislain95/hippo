import { useRouter } from 'expo-router';

import { NewsRow } from '@/features/news/NewsRow';
import { RowGroup } from '@/ui/RowGroup';

import { newsSectionTexts } from './texts';

/** « Ta veille » (RG-126): the way to the topics and the sources of the watch. */
export function NewsSection() {
  const router = useRouter();
  return (
    <RowGroup title={newsSectionTexts.title}>
      <NewsRow
        name={newsSectionTexts.open}
        label={newsSectionTexts.open}
        // Closes the sheet and opens the page in Aujourd'hui, as a failure does.
        onPress={() => router.dismissTo('/(tabs)/(today)/news')}
      />
    </RowGroup>
  );
}
