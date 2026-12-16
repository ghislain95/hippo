import { Redirect, useLocalSearchParams } from 'expo-router';

import { FilterSheet } from '@/features/library/FilterSheet';

export default function Filter() {
  const { of } = useLocalSearchParams<{ of?: string }>();
  return of === 'page' || of === 'search' ? <FilterSheet of={of} /> : <Redirect href="/library" />;
}
