import { useLocalSearchParams } from 'expo-router';

import { idOf } from '@/features/classification/routeParams';
import { FeedSheet, type FeedSheetMode } from '@/features/news/FeedSheet';

type Params = { topic?: string; general?: string; address?: string };

/** What the sheet is opened for; a link that is none of them asks where the source goes. */
function modeOf({ topic, general, address }: Params): FeedSheetMode {
  const topicId = idOf(topic);
  const feedId = idOf(address);
  if (topicId !== null) {
    return { kind: 'topic', topicId };
  }
  if (feedId !== null) {
    return { kind: 'address', feedId };
  }
  return { kind: general === undefined ? 'any' : 'general' };
}

export default function NewsFeedSheet() {
  return <FeedSheet mode={modeOf(useLocalSearchParams<Params>())} />;
}
