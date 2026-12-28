import { useLocalSearchParams } from 'expo-router';

import { FilingSheet } from '@/features/classification';
import { filingKindOf, filingTitleOf } from '@/features/classification/routeParams';

export default function Filing() {
  const { id, kind, as } = useLocalSearchParams<{ id: string; kind?: string; as?: string }>();
  return <FilingSheet itemId={id} opensOn={filingKindOf(kind)} title={filingTitleOf(as)} />;
}
