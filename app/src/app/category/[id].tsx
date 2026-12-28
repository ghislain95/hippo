import { Redirect, useLocalSearchParams } from 'expo-router';

import { CategoryCard } from '@/features/classification/card/CategoryCard';
import { cardTabOf, idOf } from '@/features/classification/routeParams';

export default function EditCategory() {
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const id = idOf(params.id);
  return id === null ? (
    <Redirect href="/library" />
  ) : (
    <CategoryCard categoryId={id} tab={cardTabOf(params.tab)} />
  );
}
