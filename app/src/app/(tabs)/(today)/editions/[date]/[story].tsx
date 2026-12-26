import { useLocalSearchParams } from 'expo-router';

import { StoryScreen } from '@/features/edition/StoryScreen';

export default function Story() {
  const { date, story, opened } = useLocalSearchParams<{
    date: string;
    story: string;
    opened?: string;
  }>();
  return <StoryScreen date={date} storyKey={story} zoomed={opened === 'zoom'} />;
}
