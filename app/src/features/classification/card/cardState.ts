// What the card of a category holds, and all that it shows of it (category-card design D2, D5, D6).
// Pure: no component derives any of it.
import type { components } from '@/api/schema.gen';
import { pathOf, type CategoryNode, type CategoryRowOfTree } from '@/features/offline/categoryTree';
import type { CategoryIconKey } from '@/ui/categoryIcons';
import { CATEGORY_PALETTE } from '@/ui/categoryPalette';

import {
  changedMembers,
  creationBody,
  descriptionError,
  fieldsOf,
  findInTree,
  nameError,
  newFields,
  placeChoices,
  type CategoryFields,
} from '../categoryChanges';
import { isNameTaken, rootColour } from '../creation';
import { createLabel } from '../filingTexts';
import { oneLine } from '../names';
import { SENDING } from '../WritePending';
import { cardTexts, takenHere } from './cardTexts';

type Schemas = components['schemas'];
type Category = Schemas['Category'];

export type CardTab = 'place' | 'look';

/** What the card was opened on: what every change is told from, whatever a sync brings. */
export type CardOpened = {
  /** The category edited, as the copy had it; null for a new one. */
  category: Category | null;
  initial: CategoryFields;
  /** The colour a new root shows and is created with (RG-59); null for one that exists. */
  rootColour: string | null;
};

export type CardState = {
  fields: CategoryFields;
  tab: CardTab;
  search: string;
  /** Another place than that of the copy was touched: until then, the place follows the copy. */
  placeTouched: boolean;
  /** How many times a place was touched: each time, VoiceOver is told where the category goes. */
  touches: number;
};

export type CardAction =
  | { type: 'name'; name: string }
  | { type: 'description'; description: string }
  /** `now`: where the copy has the category, or where a new one was to go. */
  | { type: 'place'; parentId: number | null; now: number | null }
  | { type: 'color'; color: string | null }
  | { type: 'icon'; icon: CategoryIconKey | null }
  | { type: 'tab'; tab: CardTab }
  | { type: 'search'; search: string };

/** A card on a category of the copy, or on a new one, which goes under `parentId` first. */
export function openCard(
  category: Category | null,
  parentId: number | null,
  tree: readonly CategoryNode[],
  name = '',
): CardOpened {
  return category === null
    ? { category, initial: { ...newFields(parentId), name }, rootColour: rootColour(tree) }
    : { category, initial: fieldsOf(category), rootColour: null };
}

export function cardStart({ initial }: CardOpened, tab: CardTab): CardState {
  return { fields: initial, tab, search: '', placeTouched: false, touches: 0 };
}

export function cardReducer(state: CardState, action: CardAction): CardState {
  const change = (next: Partial<CategoryFields>): CardState => ({
    ...state,
    fields: { ...state.fields, ...next },
  });
  switch (action.type) {
    case 'name':
      return change({ name: action.name });
    case 'description':
      return change({ description: action.description });
    case 'color':
      return change({ color: action.color });
    case 'icon':
      return change({ icon: action.icon });
    case 'place':
      return {
        ...change({ parentId: action.parentId }),
        placeTouched: action.parentId !== action.now,
        touches: state.touches + 1,
        search: '',
      };
    case 'tab':
      return { ...state, tab: action.tab };
    case 'search':
      return { ...state, search: action.search };
  }
}

/** What a press on the button does: writes, or shows what is missing. */
export type CardButton = {
  label: string;
  does: 'write' | 'askName' | 'showPlaces' | 'nothing';
};

export type CardView = {
  /** Where the category goes; null for the first level, undefined when a place has to be chosen. */
  place: CategoryRowOfTree | null | undefined;
  /** Where the copy has it, or where a new one was to go. */
  placeNow: number | null;
  /** The server refused the name it has, where it goes. */
  isRefused: boolean;
  /** Above its name: « Premier niveau », « Maison › Travaux › ». */
  path: string;
  /** The one directly above it, for « Comme … ». */
  parentName: string | null;
  /** The colour and the icon it will show: its own, else those above it. */
  colour: string;
  icon: string;
  /** The swatch selected; null for the colour of the one above, or none. */
  swatch: string | null;
  nameProblem: string | null;
  descriptionProblem: string | null;
  button: CardButton;
  /** Closing the card would lose something. */
  isChanged: boolean;
  creation: Schemas['CategoryCreate'];
  changed: Schemas['CategoryPatch'];
};

/** What the server gives a root without a colour, and any category without an icon (RG-59, RG-130). */
const DEFAULT_COLOUR = CATEGORY_PALETTE[0].stored;
const DEFAULT_ICON = 'folder';

/** What the card learnt from its write (`useSheetWrite`). */
type Written = {
  /** A write waits for its answer. */
  waits: boolean;
  /** The name the server refused, and where; null when it refused none. */
  refused: { name: string; parentId: number | null } | null;
  /** The members sent without an answer, to send again. */
  unanswered: ReadonlySet<string>;
};

/**
 * All that the card shows of its state on the copy as it is now. The place follows the copy until one is
 * touched; one that is no longer there, or that went below the category, is none, never another one.
 */
export function cardView(
  { fields: typed, placeTouched }: CardState,
  tree: CategoryNode[],
  { category, initial, rootColour }: CardOpened,
  { waits, refused, unanswered }: Written,
): CardView {
  const now = category === null ? undefined : findInTree(tree, category.id)?.category;
  const parentNow = now === undefined ? initial.parentId : now.parent_id;
  const fields = placeTouched ? typed : { ...typed, parentId: parentNow };
  const place = placeOf(fields.parentId, category?.id ?? null, tree);
  const above = place?.category;

  const changed = changedMembers({ ...initial, parentId: parentNow }, fields, unanswered);
  const isChanged = Object.keys(changed).length > 0;
  const creating = category === null;
  const checksName = creating || 'name' in changed;
  const nameProblem = checksName ? nameError(fields.name) : null;
  const descriptionProblem =
    creating || 'description' in changed ? descriptionError(fields.description) : null;

  const name = fields.name.trim();
  const sisters = (above?.subcategories ?? tree).filter(({ id }) => id !== category?.id);
  // Two sisters may share a name from before: they can still be described or coloured.
  const isRefused = refused?.name === name && refused.parentId === fields.parentId;
  const isTaken =
    isRefused || ((checksName || 'parent_id' in changed) && isNameTaken(name, sisters));

  const buttonOf = (): CardButton => {
    const writes = creating ? createLabel(name) : cardTexts.save;
    if (waits) {
      return { label: SENDING, does: 'nothing' };
    }
    if (name === '') {
      return { label: cardTexts.askName, does: 'askName' };
    }
    if (nameProblem !== null || descriptionProblem !== null) {
      return { label: writes, does: 'nothing' };
    }
    if (place === undefined) {
      return { label: cardTexts.askPlace, does: 'showPlaces' };
    }
    if (isTaken) {
      return { label: takenHere(name), does: 'askName' };
    }
    return { label: writes, does: creating || isChanged ? 'write' : 'nothing' };
  };

  return {
    place,
    placeNow: parentNow,
    isRefused,
    path: pathText(place),
    parentName: above === undefined ? null : oneLine(above.name),
    colour:
      fields.color ??
      above?.display_color ??
      rootColour ??
      (now?.parent_id === null ? now.display_color : DEFAULT_COLOUR),
    icon: fields.icon ?? above?.display_icon ?? DEFAULT_ICON,
    swatch: fields.color ?? (above === undefined ? rootColour : null),
    nameProblem,
    descriptionProblem,
    button: buttonOf(),
    isChanged,
    // A root has no one to take its colour from: the one shown is sent.
    creation: creationBody({
      ...fields,
      color: fields.color ?? (fields.parentId === null ? rootColour : null),
    }),
    changed,
  };
}

function placeOf(
  parentId: number | null,
  selfId: number | null,
  tree: CategoryNode[],
): CategoryRowOfTree | null | undefined {
  return parentId === null
    ? null
    : placeChoices(selfId, tree).find(({ category }) => category.id === parentId);
}

function pathText(place: CategoryRowOfTree | null | undefined): string {
  if (place === undefined) {
    return cardTexts.askPlace;
  }
  return place === null
    ? cardTexts.firstLevel
    : `${oneLine(pathOf(place.category, place.parents))} ›`;
}
