import { useRouter } from 'expo-router';

import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/categoryTree';

import { deleteConfirmation, typeDeleteConfirmation } from './confirmations';
import { askName, confirm, tell } from './dialogs';
import { categoryActions, tagActions, typeActions, type MenuEntry } from './menus';
import { alertOf, type Subject, type WriteOutcome } from './problems';
import { renameDecision, renamePrompt } from './renamePrompt';
import { useClassificationWrites } from './useClassificationWrites';

type Category = components['schemas']['Category'];
type ContentType = components['schemas']['ContentType'];
type Tag = components['schemas']['Tag'];

/** A gesture of a row, with what it does (explore design D9). */
export type RowAction = MenuEntry & { run: () => void };

/** Says an outcome by an alert, when it is said by one (explore design D7). */
export function reportOutcome(outcome: WriteOutcome<unknown>, subject: Subject): void {
  const text = alertOf(outcome, subject);
  if (text !== null) {
    tell(text);
  }
}

/**
 * The management gestures with their UI, for the shelves of the library and the review (explore
 * design D9): each row's gestures in order, disabled while a write waits, and the creation of a
 * category or a type.
 */
export function useClassificationActions() {
  const router = useRouter();
  const writes = useClassificationWrites();
  const { pending } = writes;

  const bind = (
    entries: MenuEntry[],
    run: Partial<Record<MenuEntry['key'], () => Promise<void> | void>>,
  ): RowAction[] =>
    entries.map((entry) => ({
      ...entry,
      run: () => {
        void run[entry.key]?.();
      },
    }));

  const newCategory = (parentId?: number) =>
    router.navigate(
      parentId === undefined
        ? '/category/new'
        : { pathname: '/category/new', params: { parent: String(parentId) } },
    );

  const mergeSheet = (kind: 'category' | 'type' | 'tag', id: string) =>
    router.navigate({ pathname: '/merge/[kind]/[id]', params: { kind, id } });

  /** « Organiser », opened with the same categories unfolded. */
  const arrange = (unfolded: readonly number[]) =>
    router.navigate({ pathname: '/arrange', params: { unfolded: unfolded.join(',') } });

  /** Prompts for the name of a tag, then sends it when it is one to send. */
  const renameTag = async (tag: Tag) => {
    const typed = await askName(renamePrompt(tag.name));
    if (typed === null) {
      return;
    }
    const decision = renameDecision(typed, tag.name);
    if (decision.kind === 'send') {
      reportOutcome(await writes.renameTag({ id: tag.id, body: { name: decision.name } }), 'tag');
    }
  };

  return {
    pending,
    newCategory,
    newType: () => router.navigate('/type/new'),
    arrange,
    /** `onDeleted`, here and for a type: once the server deleted it, for the list opened on it. */
    categoryActions: (
      category: Category,
      tree: CategoryNode[],
      onDeleted?: () => void,
    ): RowAction[] =>
      bind(categoryActions(category, tree, pending), {
        // At once, without confirmation: accepting is reversible (E2).
        accept: async () =>
          reportOutcome(
            await writes.updateCategory({ id: category.id, body: { status: 'active' } }),
            'category',
          ),
        edit: () =>
          router.navigate({ pathname: '/category/[id]', params: { id: String(category.id) } }),
        move: () =>
          router.navigate({
            pathname: '/category/[id]',
            params: { id: String(category.id), tab: 'place' },
          }),
        newSubcategory: () => newCategory(category.id),
        merge: () => mergeSheet('category', String(category.id)),
        delete: async () => {
          if (await confirm(deleteConfirmation(category.name))) {
            const outcome = await writes.deleteCategory(category.id);
            reportOutcome(outcome, 'category');
            if (outcome.kind === 'done' || outcome.kind === 'gone') {
              onDeleted?.();
            }
          }
        },
      }),
    typeActions: (type: ContentType, types: ContentType[], onDeleted?: () => void): RowAction[] =>
      bind(typeActions(type, types, pending), {
        accept: async () =>
          reportOutcome(
            await writes.updateContentType({ key: type.key, body: { status: 'active' } }),
            'type',
          ),
        // Not `/type/<key>`: a type may have the key `new`, which would open the creation.
        edit: () => router.navigate({ pathname: '/type/edit/[key]', params: { key: type.key } }),
        merge: () => mergeSheet('type', type.key),
        delete: async () => {
          if (await confirm(typeDeleteConfirmation(type.name))) {
            const outcome = await writes.deleteContentType(type.key);
            reportOutcome(outcome, 'type');
            if (outcome.kind === 'done' || outcome.kind === 'gone') {
              onDeleted?.();
            }
          }
        },
      }),
    tagActions: (tag: Tag, tags: Tag[]): RowAction[] =>
      bind(tagActions(tag, tags, pending), {
        rename: () => renameTag(tag),
        merge: () => mergeSheet('tag', String(tag.id)),
      }),
  };
}
