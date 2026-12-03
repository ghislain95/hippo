import { useLocalSearchParams } from 'expo-router';

import { ItemScreen } from '@/features/library/ItemScreen';

export default function Item() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ItemScreen id={id} />;
}
