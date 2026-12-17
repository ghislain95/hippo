import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import type { components } from '@/api/schema.gen';
import { tell } from '@/features/classification/dialogs';
import type { WriteOutcome } from '@/features/classification/problems';
import {
  sendBounded,
  WRITE_TIMEOUT_MS,
  type Send,
} from '@/features/classification/useClassificationWrites';

import {
  addTopic,
  keepFeed,
  linkFeed,
  stopTopic,
  type Link,
  type NewsChoices,
  type NewsFeed,
  type NewsTopic,
} from './choices';
import { useTellNews } from './NewsNotices';
import { alertFor, type Subject } from './problems';
import { newsTexts } from './texts';
import { NEWS_QUERY_KEY } from './useNewsChoices';

type Schemas = components['schemas'];

/** The changes of the watch run under this key, one at a time. */
export const NEWS_MUTATION_KEY = ['news'] as const;

/** When the server asks a site first, 30 seconds at most (news-sources design D7). */
export const SITE_TIMEOUT_MS = 40_000;

type Write<A, T> = {
  send: Send<A, T>;
  /** What the change does to the choices shown, until they are read again. */
  apply: (choices: NewsChoices, args: A, answer: T) => NewsChoices;
  /** 15 seconds, but for what asks a site. */
  timeoutMs?: (args: A) => number;
};

/** Whether a change waits: the gesture just made is then lost, and said to be. */
function useRefuseWhenBusy(): () => boolean {
  const queryClient = useQueryClient();
  const tellNews = useTellNews();
  return useCallback(() => {
    // Read now, not at the last render: two gestures in a row see the first one waiting.
    const isBusy = queryClient.isMutating({ mutationKey: NEWS_MUTATION_KEY }) > 0;
    if (isBusy) {
      tellNews({ text: newsTexts.busy, done: false });
    }
    return isBusy;
  }, [queryClient, tellNews]);
}

/**
 * One route as a mutation, as the management writes (conventions, « Écritures de gestion »): online
 * only, never queued nor retried, one at a time, bounded. The choices are read again after each
 * attempt. Never throws.
 */
function useNewsWrite<A, T>({
  send,
  apply,
  timeoutMs = () => WRITE_TIMEOUT_MS,
}: Write<A, T>): (args: A) => Promise<WriteOutcome<T>> {
  const queryClient = useQueryClient();
  const refuse = useRefuseWhenBusy();
  const { mutateAsync } = useMutation({
    mutationKey: NEWS_MUTATION_KEY,
    mutationFn: async (args: A) => {
      const outcome = await sendBounded(send, args, timeoutMs(args));
      if (outcome.kind === 'done') {
        queryClient.setQueryData<NewsChoices>(
          NEWS_QUERY_KEY,
          (choices) => choices && apply(choices, args, outcome.data),
        );
      }
      // Also drops a read begun before the change, which would bring the former state back.
      void queryClient.invalidateQueries({ queryKey: NEWS_QUERY_KEY });
      return outcome;
    },
    networkMode: 'always',
    retry: 0,
  });

  return useCallback(
    async (args: A) => {
      if (refuse()) {
        return { kind: 'busy' };
      }
      return mutateAsync(args);
    },
    [mutateAsync, refuse],
  );
}

const followTopic: Write<Schemas['TopicFollow'], NewsTopic> = {
  send: (client, body, signal) => client.POST('/api/news/topics', { body, signal }),
  apply: (choices, _body, topic) => addTopic(choices, topic, { follows: true }),
};

const updateTopic: Write<{ id: number; body: Schemas['TopicPatch'] }, NewsTopic> = {
  send: (client, { id, body }, signal) =>
    client.PATCH('/api/news/topics/{topic_id}', {
      params: { path: { topic_id: id } },
      body,
      signal,
    }),
  apply: (choices, _args, topic) => addTopic(choices, topic, { follows: false }),
};

const unfollowTopic: Write<number, undefined> = {
  send: (client, id, signal) =>
    client.DELETE('/api/news/topics/{topic_id}', { params: { path: { topic_id: id } }, signal }),
  apply: stopTopic,
};

const changeLink: Write<Link, undefined> = {
  send: (client, { topicId, feedId, linked }, signal) => {
    const request = { params: { path: { topic_id: topicId, feed_id: feedId } }, signal };
    return linked
      ? client.PUT('/api/news/topics/{topic_id}/feeds/{feed_id}', request)
      : client.DELETE('/api/news/topics/{topic_id}/feeds/{feed_id}', request);
  },
  apply: linkFeed,
};

const addFeed: Write<Schemas['FeedAdd'], NewsFeed> = {
  send: (client, body, signal) => client.POST('/api/news/feeds', { body, signal }),
  apply: (choices, { topic_ids, catalogue_feed }, feed) =>
    keepFeed(choices, { feed, topicIds: topic_ids, catalogueKey: catalogue_feed }),
  timeoutMs: ({ url }) => (url === undefined ? WRITE_TIMEOUT_MS : SITE_TIMEOUT_MS),
};

const updateFeed: Write<{ id: number; body: Schemas['FeedPatch'] }, NewsFeed> = {
  send: (client, { id, body }, signal) =>
    client.PATCH('/api/news/feeds/{feed_id}', { params: { path: { feed_id: id } }, body, signal }),
  apply: (choices, _args, feed) => keepFeed(choices, { feed }),
  timeoutMs: ({ body }) => (body.address === undefined ? WRITE_TIMEOUT_MS : SITE_TIMEOUT_MS),
};

const retryFeed: Write<number, NewsFeed> = {
  send: (client, id, signal) =>
    client.POST('/api/news/feeds/{feed_id}/retry', { params: { path: { feed_id: id } }, signal }),
  apply: (choices, _id, feed) => keepFeed(choices, { feed }),
  timeoutMs: () => SITE_TIMEOUT_MS,
};

/** Whether a change waits for its answer, from any screen. */
export const useNewsSending = (): boolean => useIsMutating({ mutationKey: NEWS_MUTATION_KEY }) > 0;

/** The changes of the topics and sources (RG-126, RG-127), each answering its outcome. */
export function useNewsWrites() {
  return {
    /** Asked before a confirmation, so that what is confirmed is sent. */
    refuseWhenBusy: useRefuseWhenBusy(),
    followTopic: useNewsWrite(followTopic),
    updateTopic: useNewsWrite(updateTopic),
    unfollowTopic: useNewsWrite(unfollowTopic),
    changeLink: useNewsWrite(changeLink),
    addFeed: useNewsWrite(addFeed),
    updateFeed: useNewsWrite(updateFeed),
    retryFeed: useNewsWrite(retryFeed),
  };
}

/** Says by an alert why a change was not made; whether it was. */
export function wasDone(outcome: WriteOutcome<unknown>, subject: Subject): boolean {
  const alert = alertFor(outcome, subject);
  if (alert !== null) {
    tell(alert);
  }
  return outcome.kind === 'done';
}
