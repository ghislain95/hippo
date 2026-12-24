import { useLocalSearchParams } from 'expo-router';

import { FicheScreen } from '@/features/fiche/FicheScreen';
import { ReviewBar } from '@/features/review/ReviewBar';

export default function Item() {
  const { id, from, opened } = useLocalSearchParams<{
    id: string;
    from?: string;
    opened?: string;
  }>();
  // `from` is set by a card of the review alone, whose gestures the fiche then has; `opened` by a
  // large cover of Aujourd'hui, from which the fiche grows.
  return (
    <FicheScreen
      id={id}
      bar={from === 'review' ? ReviewBar : undefined}
      zoomed={opened === 'zoom'}
    />
  );
}
