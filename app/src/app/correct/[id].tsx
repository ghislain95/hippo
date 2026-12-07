import { useLocalSearchParams } from 'expo-router';

import { CorrectSheet } from '@/features/classification';

export default function Correct() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CorrectSheet itemId={id} />;
}
