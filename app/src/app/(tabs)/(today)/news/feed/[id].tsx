import { Redirect, useLocalSearchParams } from 'expo-router';

import { idOf } from '@/features/classification/routeParams';
import { FeedScreen } from '@/features/news/FeedScreen';

export default function NewsFeed() {
  const id = idOf(useLocalSearchParams<{ id: string }>().id);
  return id === null ? <Redirect href="/news" /> : <FeedScreen feedId={id} />;
}
