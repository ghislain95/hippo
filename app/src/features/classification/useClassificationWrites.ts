import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { apiClient, type ApiClient } from '@/api/client';
import type { components } from '@/api/schema.gen';
import { useRequestSync } from '@/features/offline/useSyncState';

import { useAwaitCategory } from './awaitedCategories';
import { failureOutcome, outcomeOf, type ClientAnswer, type WriteOutcome } from './problems';

type Schemas = components['schemas'];

/** Every management write runs under this key: one at a time for the whole app. */
export const CLASSIFICATION_MUTATION_KEY = ['classification'] as const;

/** A write without an answer for this long is no answer (explore design D6). */
export const WRITE_TIMEOUT_MS = 15_000;

/** One request of a write, by the generated client, cancelled with `signal`. */
export type Send<A, T> = (
  client: ApiClient,
  args: A,
  signal: AbortSignal,
) => Promise<ClientAnswer<T>>;

/**
 * Sends one write, bounded by `WRITE_TIMEOUT_MS` unless another bound is given, and answers its
 * outcome; never throws. Shared with the completion of the review (review design D11) and the
 * network actions of the fiche (item-fiche design D14).
 */
export async function sendBounded<A, T>(
  send: Send<A, T>,
  args: A,
  timeoutMs: number = WRITE_TIMEOUT_MS,
): Promise<WriteOutcome<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return outcomeOf(await send(apiClient, args, controller.signal));
  } catch (error) {
    return failureOutcome(error);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * One management route as a mutation (explore design D6): online only and never retried by
 * TanStack (`networkMode: 'always'`, no scope: anything else would queue it), refused while
 * another write waits, bounded, and followed by one sync whatever its outcome; `onDone` is called before
 * that sync. Never throws.
 */
function useWrite<A, T>(
  send: Send<A, T>,
  onDone?: (written: T) => void,
): (args: A) => Promise<WriteOutcome<T>> {
  const queryClient = useQueryClient();
  const requestSync = useRequestSync();
  const { mutateAsync } = useMutation({
    mutationKey: CLASSIFICATION_MUTATION_KEY,
    mutationFn: (args: A) => sendBounded(send, args),
    networkMode: 'always',
    retry: 0,
  });

  return useCallback(
    async (args: A) => {
      // Read now, not at the last render: two gestures in a row see the first one waiting.
      if (queryClient.isMutating({ mutationKey: CLASSIFICATION_MUTATION_KEY }) > 0) {
        return { kind: 'busy' };
      }
      const outcome = await mutateAsync(args);
      if (outcome.kind === 'done') {
        onDone?.(outcome.data);
      }
      // Shows a success, or the server's state after a refusal or a lost answer. Not awaited.
      void requestSync();
      return outcome;
    },
    [mutateAsync, onDone, queryClient, requestSync],
  );
}

const sendCreateCategory: Send<Schemas['CategoryCreate'], Schemas['Category']> = (
  client,
  body,
  signal,
) => client.POST('/api/categories', { body, signal });

const sendUpdateCategory: Send<
  { id: number; body: Schemas['CategoryPatch'] },
  Schemas['Category']
> = (client, { id, body }, signal) =>
  client.PATCH('/api/categories/{category_id}', {
    params: { path: { category_id: id } },
    body,
    signal,
  });

const sendDeleteCategory: Send<number, undefined> = (client, id, signal) =>
  client.DELETE('/api/categories/{category_id}', {
    params: { path: { category_id: id } },
    signal,
  });

const sendMergeCategory: Send<
  { id: number; body: Schemas['CategoryMerge'] },
  Schemas['Category']
> = (client, { id, body }, signal) =>
  client.POST('/api/categories/{category_id}/merge', {
    params: { path: { category_id: id } },
    body,
    signal,
  });

const sendArrangeCategories: Send<Schemas['CategoryArrangement'], undefined> = (
  client,
  body,
  signal,
) => client.PATCH('/api/categories', { body, signal });

const sendCreateContentType: Send<Schemas['ContentTypeCreate'], Schemas['ContentType']> = (
  client,
  body,
  signal,
) => client.POST('/api/content-types', { body, signal });

const sendUpdateContentType: Send<
  { key: string; body: Schemas['ContentTypePatch'] },
  Schemas['ContentType']
> = (client, { key, body }, signal) =>
  client.PATCH('/api/content-types/{type_key}', {
    params: { path: { type_key: key } },
    body,
    signal,
  });

const sendDeleteContentType: Send<string, undefined> = (client, key, signal) =>
  client.DELETE('/api/content-types/{type_key}', {
    params: { path: { type_key: key } },
    signal,
  });

const sendMergeContentType: Send<
  { key: string; body: Schemas['ContentTypeMerge'] },
  Schemas['ContentType']
> = (client, { key, body }, signal) =>
  client.POST('/api/content-types/{type_key}/merge', {
    params: { path: { type_key: key } },
    body,
    signal,
  });

const sendRenameTag: Send<{ id: number; body: Schemas['TagPatch'] }, Schemas['Tag']> = (
  client,
  { id, body },
  signal,
) => client.PATCH('/api/tags/{tag_id}', { params: { path: { tag_id: id } }, body, signal });

const sendMergeTag: Send<{ id: number; body: Schemas['TagMerge'] }, Schemas['Tag']> = (
  client,
  { id, body },
  signal,
) => client.POST('/api/tags/{tag_id}/merge', { params: { path: { tag_id: id } }, body, signal });

/**
 * The management writes of the app (explore design D6), each answering its outcome. The app never
 * writes the copy: what is shown comes back by the sync after the write, but a category or a type just created
 * (`awaitedCategories`, and `useLibrary` in « Ranger »).
 */
export function useClassificationWrites() {
  return {
    /** A write waits for its answer. */
    pending: useIsMutating({ mutationKey: CLASSIFICATION_MUTATION_KEY }) > 0,
    createCategory: useWrite(sendCreateCategory, useAwaitCategory()),
    updateCategory: useWrite(sendUpdateCategory),
    deleteCategory: useWrite(sendDeleteCategory),
    mergeCategory: useWrite(sendMergeCategory),
    arrangeCategories: useWrite(sendArrangeCategories),
    createContentType: useWrite(sendCreateContentType),
    updateContentType: useWrite(sendUpdateContentType),
    deleteContentType: useWrite(sendDeleteContentType),
    mergeContentType: useWrite(sendMergeContentType),
    renameTag: useWrite(sendRenameTag),
    mergeTag: useWrite(sendMergeTag),
  };
}
