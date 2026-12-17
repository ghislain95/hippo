import { Redirect, useLocalSearchParams } from 'expo-router';

import { idOf } from '@/features/classification/routeParams';
import { TopicScreen } from '@/features/news/TopicScreen';

export default function NewsTopic() {
  const id = idOf(useLocalSearchParams<{ id: string }>().id);
  return id === null ? <Redirect href="/news" /> : <TopicScreen topicId={id} />;
}
