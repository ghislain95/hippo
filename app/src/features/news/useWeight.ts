import { useCallback, useState } from 'react';

import type { NewsTopic, TopicWeight } from './choices';
import { useNewsWrites, wasDone } from './useNewsWrites';

/**
 * The weight of a topic (RG-141), on its card and on its page: the one asked shows until the server
 * answers, then the topic it answered, or the weight before when it did not. The same one sends nothing.
 */
export function useWeight({ id, weight }: NewsTopic) {
  const { updateTopic, refuseWhenBusy } = useNewsWrites();
  const [asked, setAsked] = useState<TopicWeight | null>(null);
  const shown = asked ?? weight;

  const choose = useCallback(
    async (next: TopicWeight) => {
      // The one asked before, still on its way, stays shown.
      if (next === shown || refuseWhenBusy()) {
        return;
      }
      setAsked(next);
      wasDone(await updateTopic({ id, body: { weight: next } }), 'topic');
      setAsked(null);
    },
    [id, refuseWhenBusy, shown, updateTopic],
  );

  return { shown, choose };
}
