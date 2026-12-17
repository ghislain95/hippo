import { useLocalSearchParams } from 'expo-router';

import { RecipeSheet, shownOf } from '@/features/shopping/RecipeSheet';

export default function RecipeShoppingSheet() {
  const { id, ...shown } = useLocalSearchParams<{ id: string; chosen?: string; ticked?: string }>();
  return <RecipeSheet itemId={id} shown={shownOf(shown)} />;
}
