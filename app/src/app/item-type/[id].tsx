import { useLocalSearchParams } from 'expo-router';

import { ItemTypeSheet } from '@/features/classification';

export default function ItemType() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ItemTypeSheet itemId={id} />;
}
