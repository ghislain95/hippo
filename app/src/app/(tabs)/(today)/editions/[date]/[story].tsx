import { useLocalSearchParams } from 'expo-router';

import { StoryScreen } from '@/features/edition/StoryScreen';

export default function Story() {
  const { date, story } = useLocalSearchParams<{ date: string; story: string }>();
  return <StoryScreen date={date} storyKey={story} />;
}
