import { useLocalSearchParams } from 'expo-router';

import { NoteSheet } from '@/features/fiche/NoteSheet';

export default function Note() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <NoteSheet itemId={id} />;
}
