import { useLocalSearchParams } from 'expo-router';

import { AnnotationsSheet } from '@/features/fiche/AnnotationsSheet';

export default function Annotations() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AnnotationsSheet itemId={id} />;
}
