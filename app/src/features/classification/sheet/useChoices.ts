import { useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard } from 'react-native';

import type { components } from '@/api/schema.gen';
import type { Filing } from '@/features/offline/itemCategories';
import { listTags } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';

import { findInTree } from '../categoryChanges';
import { aboveChecked } from '../filing';
import { tagAdded, tagTakenOut, typeCreated } from '../filingTexts';
import { oneLine } from '../names';
import { useUnfolded } from '../tree/useUnfolded';
import type { FilingKind } from './FilingKinds';
import { searchFor } from './search';
import { useCategoryGestures } from './useCategoryGestures';
import type { useFilingDraft } from './useFilingDraft';
import type { Writing } from './useWriting';

type Item = Pick<
  ReturnType<typeof useFilingDraft>,
  'draft' | 'tree' | 'types' | 'change' | 'addCategory' | 'addType'
> &
  Pick<Writing, 'isWriting'>;

type Options = {
  /** The kind the sheet comes with. */
  opensOn: FilingKind;
  /** Brings a category in sight in the tree. */
  show: (id: number) => void;
  toTop: () => void;
};

/** As `undoAfter` of a message: how long the second of a double touch may come after the first. */
const DOUBLE_TOUCH_MS = 400;

const NO_CATEGORY: Filing = { main: null, others: [] };

/**
 * What « Ranger » offers and what each choice does to its draft (filing-sheet design D3 to D5): the open
 * kind, the text of the field, what it finds, and what is unfolded in the tree.
 */
export function useChoices(item: Item, { opensOn, show, toTop }: Options) {
  const { draft, tree, types, change, isWriting } = item;
  const tags = useCopyQuery(['filing', 'tags'], listTags).value ?? [];
  const [kind, setKind] = useState(opensOn);
  const [turned, setTurned] = useState(false);
  const [typed, setTyped] = useState('');
  const { unfolded, toggle: fold, unfold } = useUnfolded();
  /** When a creation was last answered: the list came back under the finger. */
  const createdAt = useRef(0);
  // Decided once, when the item comes: the branches that hold one of its categories.
  const [branches, setBranches] = useState(false);
  if (!branches && draft !== null) {
    setBranches(true);
    unfold(aboveChecked(tree, draft.filing));
  }

  const { filing, tags: chosenTags } = draft ?? { filing: NO_CATEGORY, tags: [] };
  const search = searchFor(typed, { tree, types, tags }, chosenTags);
  const categories = useCategoryGestures({
    tree,
    filing,
    onChange: (next) => change({ filing: next }),
    focuses: search.categories !== null,
  });

  const type = (text: string) => {
    setTyped(text);
    toTop();
  };
  /** The field is ready for something else, and all the choices are seen again. */
  const settle = () => {
    setTyped('');
    Keyboard.dismiss();
  };
  /** The tree is back, with a category in its place under `parents`. */
  const showUnder = (parents: readonly { id: number }[], id: number) => {
    settle();
    unfold(parents.map((above) => above.id));
    show(id);
  };
  /** After a gesture on a category the field found. */
  const inPlace = (id: number) => {
    const at = search.categories?.find(({ category }) => category.id === id);
    if (at !== undefined) {
      showUnder(at.parents, id);
    }
  };
  const move = (id: number) => {
    categories.move(id);
    inPlace(id);
  };
  const giveType = (key: string) => {
    change({ contentType: key });
    settle();
  };
  // VoiceOver is told: the row or the chip touched is gone.
  const changeTags = (next: readonly string[], said: string) => {
    change({ tags: next });
    AccessibilityInfo.announceForAccessibility(said);
  };
  const addTag = (name: string) => {
    changeTags([...chosenTags, name], tagAdded(name));
    settle();
  };
  /** Created by the server for this item: it goes there, as with a touch on its name. */
  const onCategoryCreated = (created: components['schemas']['Category']) => {
    const above = created.parent_id === null ? null : findInTree(tree, created.parent_id);
    createdAt.current = Date.now();
    item.addCategory(created);
    categories.move(created.id);
    showUnder(above === null ? [] : [...above.parents, above.category], created.id);
  };
  const onTypeCreated = (created: components['schemas']['ContentType']) => {
    createdAt.current = Date.now();
    item.addType(created);
    giveType(created.key);
    AccessibilityInfo.announceForAccessibility(typeCreated(oneLine(created.name)));
  };
  /** A choice, which does nothing while the sheet writes, nor for the second touch on « Créer ». */
  const choice =
    <Given extends unknown[]>(choose: (...given: Given) => void) =>
    (...given: Given) => {
      if (!isWriting() && Date.now() - createdAt.current >= DOUBLE_TOUCH_MS) {
        choose(...given);
      }
    };

  return {
    kind,
    /** Whether a kind was opened by a touch: the first one comes with the sheet. */
    turned,
    /** Opens another kind, the field emptied. */
    open: (next: FilingKind) => {
      if (next !== kind) {
        setTurned(true);
        setKind(next);
        type('');
      }
    },
    typed,
    type,
    search,
    unfolded,
    fold,
    move: choice(move),
    check: choice((id: number) => {
      if (categories.check(id)) {
        inPlace(id);
      }
    }),
    makeMain: choice((id: number) => {
      categories.makeMain(id);
      inPlace(id);
    }),
    giveType: choice(giveType),
    // Not choices: they end a write of the sheet.
    onCategoryCreated,
    onTypeCreated,
    addTag: choice(addTag),
    takeOutTag: choice((name: string) =>
      changeTags(
        chosenTags.filter((each) => each !== name),
        tagTakenOut(name),
      ),
    ),
    /**
     * The return key chooses what has the very name typed, or adds the tag; it never creates a category
     * nor a type. Without anything to choose, iOS closes the keyboard and the text stays.
     */
    onReturn: choice(() => {
      const { same, tagAdded: tag } = search;
      if (kind === 'category' && same.category !== null) {
        move(same.category);
      } else if (kind === 'type' && same.type !== null) {
        giveType(same.type);
      } else if (kind === 'tags' && tag !== null) {
        addTag(tag);
      }
    }),
  };
}
