import { useLocalSearchParams } from 'expo-router';

import { TranscriptSheet } from '@/features/fiche/TranscriptSheet';

export default function Transcript() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TranscriptSheet itemId={id} />;
}
