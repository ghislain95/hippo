import { Redirect, useLocalSearchParams } from 'expo-router';

import { filterKindOf } from '@/features/library/filterKind';
import { FilterSheet } from '@/features/library/FilterSheet';

export default function Filter() {
  const kind = filterKindOf(useLocalSearchParams<{ kind: string }>().kind);
  return kind === null ? <Redirect href="/library" /> : <FilterSheet kind={kind} />;
}
