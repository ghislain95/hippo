import { useLocalSearchParams } from 'expo-router';

import { FilingSheet } from '@/features/classification';

export default function Filing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <FilingSheet itemId={id} />;
}
