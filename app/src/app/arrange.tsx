import { useLocalSearchParams } from 'expo-router';

import { ArrangeScreen } from '@/features/classification/arrange/ArrangeScreen';
import { idsOf } from '@/features/classification/routeParams';

export default function Arrange() {
  const { unfolded } = useLocalSearchParams<{ unfolded?: string }>();
  return <ArrangeScreen unfolded={idsOf(unfolded)} />;
}
