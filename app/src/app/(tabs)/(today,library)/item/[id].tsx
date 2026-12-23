import { useLocalSearchParams } from 'expo-router';

import { FicheScreen } from '@/features/fiche/FicheScreen';
import { ReviewBar } from '@/features/review/ReviewBar';

export default function Item() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  // `from` is set by a card of the review alone, whose gestures the fiche then has.
  return <FicheScreen id={id} bar={from === 'review' ? ReviewBar : undefined} />;
}
