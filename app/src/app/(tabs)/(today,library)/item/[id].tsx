import { useLocalSearchParams } from 'expo-router';

import { FicheScreen } from '@/features/fiche/FicheScreen';

export default function Item() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <FicheScreen id={id} />;
}
