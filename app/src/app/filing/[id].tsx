import { useLocalSearchParams } from 'expo-router';

import { FilingSheet } from '@/features/classification';
import { filingKindOf } from '@/features/classification/routeParams';

export default function Filing() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: string }>();
  return <FilingSheet itemId={id} opensOn={filingKindOf(kind)} />;
}
