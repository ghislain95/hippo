import { Redirect, useLocalSearchParams } from 'expo-router';

import { MoveSheet } from '@/features/classification/MoveSheet';
import { idOf } from '@/features/classification/routeParams';

export default function Move() {
  const id = idOf(useLocalSearchParams<{ id: string }>().id);
  return id === null ? <Redirect href="/library" /> : <MoveSheet categoryId={id} />;
}
