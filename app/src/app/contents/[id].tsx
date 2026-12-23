import { useLocalSearchParams } from 'expo-router';

import { ContentsSheet } from '@/features/fiche/ContentsSheet';

export default function Contents() {
  const { id, on, at, back } = useLocalSearchParams<{
    id: string;
    on?: string;
    at?: string;
    back?: string;
  }>();
  return <ContentsSheet itemId={id} on={on} at={at} back={back} />;
}
