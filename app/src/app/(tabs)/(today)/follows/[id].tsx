import { useLocalSearchParams } from 'expo-router';

import { ThreadScreen } from '@/features/follow/ThreadScreen';

export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ThreadScreen id={id} />;
}
