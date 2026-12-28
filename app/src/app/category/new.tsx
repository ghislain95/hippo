import { useLocalSearchParams } from 'expo-router';

import { CategoryCard } from '@/features/classification/card/CategoryCard';
import { idOf } from '@/features/classification/routeParams';

export default function NewCategory() {
  const { parent, name, item } = useLocalSearchParams<{
    parent?: string;
    name?: string;
    item?: string;
  }>();
  return (
    <CategoryCard
      categoryId={null}
      parentId={idOf(parent)}
      name={name}
      itemId={item ?? null}
      tab="place"
    />
  );
}
