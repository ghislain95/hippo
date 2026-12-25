import { useState } from 'react';
import { AccessibilityInfo, Keyboard } from 'react-native';

import type { Filing } from '@/features/offline/itemCategories';
import { listTags } from '@/features/offline/queries';
import { useCopyQuery } from '@/features/offline/useCopyQuery';

import { aboveChecked } from '../filing';
import { tagAdded, tagTakenOut } from '../filingTexts';
import { useUnfolded } from '../tree/useUnfolded';
import type { FilingKind } from './FilingKinds';
import { searchFor } from './search';
import { useCategoryGestures } from './useCategoryGestures';
import type { useFilingDraft } from './useFilingDraft';

type Item = Pick<
  ReturnType<typeof useFilingDraft>,
  'draft' | 'tree' | 'types' | 'change' | 'isWriting'
>;

type List = {
  /** Brings a category in sight in the tree. */
  show: (id: number) => void;
  toTop: () => void;
};

const NO_CATEGORY: Filing = { main: null, others: [] };

/**
 * What « Ranger » offers and what each choice does to its draft (filing-sheet design D3 to D5): the open
 * kind, the text of the field, what it finds, and what is unfolded in the tree.
 */
export function useChoices({ draft, tree, types, change, isWriting }: Item, { show, toTop }: List) {
  const tags = useCopyQuery(['filing', 'tags'], listTags).value ?? [];
  const [kind, setKind] = useState<FilingKind>('category');
  const [turned, setTurned] = useState(false);
  const [typed, setTyped] = useState('');
  const { unfolded, toggle: fold, unfold } = useUnfolded();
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
  /** After a gesture on a category the field found: it is shown in its place in the tree. */
  const inPlace = (id: number) => {
    const at = search.categories?.find(({ category }) => category.id === id);
    if (at !== undefined) {
      settle();
      unfold(at.parents.map((above) => above.id));
      show(id);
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
  /** A choice, which does nothing while the button writes. */
  const choice =
    <Given extends unknown[]>(choose: (...given: Given) => void) =>
    (...given: Given) => {
      if (!isWriting()) {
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
