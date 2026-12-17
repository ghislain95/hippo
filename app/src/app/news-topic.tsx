import { useLocalSearchParams } from 'expo-router';

import { idOf } from '@/features/classification/routeParams';
import { TopicForm } from '@/features/news/TopicForm';

export default function NewsTopicSheet() {
  const { key, id } = useLocalSearchParams<{ key?: string; id?: string }>();
  if (id !== undefined) {
    // No topic has the id 0: the sheet says that it is gone.
    return <TopicForm mode={{ kind: 'change', id: idOf(id) ?? 0 }} />;
  }
  return <TopicForm mode={key === undefined ? { kind: 'create' } : { kind: 'follow', key }} />;
}
