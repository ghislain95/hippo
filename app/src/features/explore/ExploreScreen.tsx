import {
  useClassificationActions,
  type RowAction,
} from '@/features/classification/useClassificationActions';
import { WritePending } from '@/features/classification/WritePending';
import { useOpenLibrary } from '@/features/library/openLibrary';
import { CopyGate } from '@/features/offline/CopyGate';
import { ResyncNotice } from '@/features/offline/ResyncNotice';
import { SyncLine } from '@/features/offline/SyncLine';
import { useCopyGate } from '@/features/offline/useCopyGate';
import type { MenuAction } from '@/ui/ContextMenu';
import { Screen } from '@/ui/Screen';
import { ThemedText } from '@/ui/ThemedText';

import { CategoryTree } from './CategoryTree';
import { ExploreSection } from './ExploreSection';
import { TagCloud } from './TagCloud';
import { TypeList } from './TypeList';
import { useExplore } from './useExplore';

/** A gesture as its row's context menu and accessibility actions take it. */
function menuOf(actions: RowAction[]): MenuAction[] {
  return actions.map(({ run, ...action }) => ({ ...action, onPress: run }));
}

/**
 * Explorer: how the library is filed, from the copy only (explore design D2). A row opens the
 * library on it; a long press, its management gestures.
 */
export function ExploreScreen() {
  const actions = useClassificationActions();
  const explore = useExplore();
  const gate = useCopyGate(explore.unavailable);
  const openLibrary = useOpenLibrary();
  const value = explore.value;
  const carried = value?.tags.filter((tag) => tag.item_count > 0) ?? [];

  return (
    <Screen testID="explore-screen">
      <SyncLine />
      {gate !== 'content' ? (
        <CopyGate gate={gate} />
      ) : (
        <>
          <ResyncNotice />
          <WritePending pending={actions.pending} />
          {value === undefined ? null : (
            <>
              <ExploreSection title="Catégories">
                <CategoryTree
                  categories={value.categories}
                  actionsOf={(category) =>
                    menuOf(actions.categoryActions(category, value.categories))
                  }
                  onOpen={(category) =>
                    openLibrary({ category: { id: category.id, name: category.name } })
                  }
                  onNew={() => actions.newCategory()}
                />
              </ExploreSection>
              {value.types.length === 0 ? null : (
                <ExploreSection title="Types">
                  <TypeList
                    types={value.types}
                    actionsOf={(type) => menuOf(actions.typeActions(type, value.types))}
                    onOpen={(type) => openLibrary({ type: { id: type.key, name: type.name } })}
                  />
                </ExploreSection>
              )}
              {carried.length === 0 ? null : (
                <ExploreSection title="Tags">
                  <TagCloud
                    tags={carried}
                    actionsOf={(tag) => menuOf(actions.tagActions(tag, value.tags))}
                    onOpen={(tag) => openLibrary({ tags: [{ id: tag.id, name: tag.name }] })}
                  />
                </ExploreSection>
              )}
              {/* Every row has gestures: the help line comes with the first one. */}
              {value.categories.length + value.types.length + carried.length === 0 ? null : (
                <ThemedText size="caption" color="textMuted" style={{ textAlign: 'center' }}>
                  Appui long sur une catégorie, un type ou un tag pour le gérer.
                </ThemedText>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
