import { Redirect, useLocalSearchParams } from 'expo-router';

import { CategoryForm } from '@/features/classification/CategoryForm';
import { idOf } from '@/features/classification/routeParams';

export default function EditCategory() {
  const id = idOf(useLocalSearchParams<{ id: string }>().id);
  return id === null ? <Redirect href="/explore" /> : <CategoryForm categoryId={id} />;
}
