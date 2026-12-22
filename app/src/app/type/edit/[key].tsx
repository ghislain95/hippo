import { Redirect, useLocalSearchParams } from 'expo-router';

import { typeKeyOf } from '@/features/classification/routeParams';
import { TypeForm } from '@/features/classification/TypeForm';

export default function EditType() {
  const key = typeKeyOf(useLocalSearchParams<{ key: string }>().key);
  return key === null ? <Redirect href="/library" /> : <TypeForm typeKey={key} />;
}
