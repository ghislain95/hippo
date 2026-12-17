import { useLocalSearchParams } from 'expo-router';

import { PastEditionScreen } from '@/features/edition/PastEditionScreen';

export default function PastEdition() {
  const { date } = useLocalSearchParams<{ date: string }>();
  return <PastEditionScreen date={date} />;
}
