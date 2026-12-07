import { useLocalSearchParams } from 'expo-router';

import { CategoryForm } from '@/features/classification/CategoryForm';
import { idOf } from '@/features/classification/routeParams';

export default function NewCategory() {
  const { parent } = useLocalSearchParams<{ parent?: string }>();
  return <CategoryForm categoryId={null} parentId={idOf(parent)} />;
}
