import {
  useCallback,
  useEffect,
  useEffectEvent,
  useReducer,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { AccessibilityInfo, type TextInputInstance, type ViewInstance } from 'react-native';

import type { components } from '@/api/schema.gen';
import { pathOf, type CategoryNode } from '@/features/offline/categoryTree';
import { afterDrawn } from '@/ui/afterDrawn';
import type { CategoryIconKey } from '@/ui/categoryIcons';
import { useToast } from '@/ui/Toast';
import { useLeaving } from '@/ui/useLeaving';

import { takenName, takenNameMessage } from '../categoryChanges';
import { announceCreated } from '../createdEvents';
import { existsNow } from '../filingTexts';
import { useFlight } from '../flight/flight';
import { frameInSheet } from '../flight/windowFrame';
import { announceMoved } from '../moveEvents';
import { oneLine } from '../names';
import { useClassificationWrites } from '../useClassificationWrites';
import { useCloseSheet, useIsShown } from '../useCloseSheet';
import { useSheetWrite } from '../useSheetWrite';
import { cardReducer, cardStart, cardView, type CardOpened, type CardTab } from './cardState';
import { cardTexts, createdText, movedText, placedAnnouncement } from './cardTexts';

type Category = components['schemas']['Category'];

/** Nothing was created, or no screen was told of it. */
const NOT_TOLD = { isSeen: false, flies: false };

/**
 * The state of the card on the live tree, what a touch does to it, and its write (category-card design
 * D2, D6). `itemId`: opened from « Ranger », whose sheet is told of what is created. `header`: what leaves
 * for the place of the category once it is created. What the rows and the fields are given to call stays
 * the same from one drawing to the next.
 */
export function useCategoryCard(
  opened: CardOpened,
  tree: CategoryNode[],
  {
    tab,
    itemId,
    header,
  }: { tab: CardTab; itemId: string | null; header: RefObject<ViewInstance | null> },
) {
  const { category } = opened;
  const creating = category === null;
  const [state, dispatch] = useReducer(cardReducer, undefined, () => cardStart(opened, tab));
  const writes = useClassificationWrites();
  const write = useSheetWrite('category', creating);
  const { forgetTaken } = write;
  /** The name last sent, and where: what a refusal is about, whatever a sync brings since. */
  const [asked, setAsked] = useState<{ name: string; parentId: number | null } | null>(null);
  /** The header is on its way to the category: the card has it no more. */
  const [headerLeft, setHeaderLeft] = useState(false);
  const view = cardView(state, tree, opened, {
    // Until the card has closed: the tree has the category by then, and its name would be taken.
    waits: writes.pending || headerLeft,
    refused: write.taken === null ? null : asked,
    unanswered: write.unanswered,
  });
  const close = useCloseSheet();
  const isShown = useIsShown();
  const leave = useLeaving({ holds: view.isChanged && !write.sending });
  const toast = useToast();
  const nameField = useRef<TextInputInstance>(null);
  const { leave: land } = useFlight();

  const { place } = view;
  const name = state.fields.name.trim();
  /** The one it goes under, with those above it: « Maison › Ménage »; null at the first level. */
  const path = place ? oneLine(pathOf(place.category, place.parents)) : null;

  /** Whether the screen under the card shows it; its header then leaves for there. */
  const tellCreated = (created: Category, above: readonly number[]) => {
    const shown = isShown();
    const from = shown ? frameInSheet(header.current) : null;
    const isSeen = announceCreated({ category: created, above, itemId, shown });
    if (!isSeen || from === null) {
      return { isSeen, flies: false };
    }
    const { id, display_color: colour, display_icon: icon } = created;
    // Back once nothing flies any more, if the card is still there.
    const flies = land({ id, colour, icon, from }, () => setHeaderLeft(false));
    setHeaderLeft(flies);
    return { isSeen, flies };
  };

  const submit = () => {
    const isMoved = 'parent_id' in view.changed;
    setAsked({ name, parentId: place?.category.id ?? null });
    const above = place ? [...place.parents, place.category].map(({ id }) => id) : [];
    return write.send({
      request: () =>
        category === null
          ? writes.createCategory(view.creation)
          : writes.updateCategory({ id: category.id, body: view.changed }),
      members: creating ? [] : Object.keys(view.changed),
      // Nothing exists yet that could be merged.
      takenMessage: (creating ? takenName : takenNameMessage)(name, view.parentName),
      leave: (written) => {
        const { isSeen, flies } =
          written !== null && creating ? tellCreated(written, above) : NOT_TOLD;
        if (written !== null && creating && itemId !== null) {
          // Its sheet shows it. It may be gone too.
          if (!isSeen) {
            toast({ text: existsNow(oneLine(written.name)) });
          }
        } else if (written !== null) {
          if (!creating && isMoved) {
            announceMoved({ above });
          }
          toast({
            text: creating
              ? createdText(name, path)
              : isMoved
                ? movedText(name, path)
                : cardTexts.saved,
          });
        }
        // iOS closes a picture of the card: its header must have gone from it before.
        leave(flies ? () => afterDrawn(close) : close);
      },
    });
  };

  const press = () => {
    switch (view.button.does) {
      case 'askName':
        nameField.current?.focus();
        break;
      case 'showPlaces':
        dispatch({ type: 'tab', tab: 'place' });
        break;
      case 'write':
        void submit();
        break;
      case 'nothing':
    }
  };

  // VoiceOver stays on the row touched: it is told where the category went.
  const { touches } = state;
  const announcePlace = useEffectEvent(() =>
    AccessibilityInfo.announceForAccessibility(
      placedAnnouncement(name || cardTexts.yourCategory, path),
    ),
  );
  useEffect(() => {
    if (touches > 0) {
      announcePlace();
    }
  }, [touches]);

  const placeNow = useRef(view.placeNow);
  useEffect(() => {
    placeNow.current = view.placeNow;
  });

  return {
    state,
    view,
    write,
    path,
    headerLeft,
    press,
    nameField,
    setName: useCallback(
      (typed: string) => {
        forgetTaken();
        dispatch({ type: 'name', name: typed });
      },
      [forgetTaken],
    ),
    setDescription: useCallback(
      (description: string) => dispatch({ type: 'description', description }),
      [],
    ),
    // Refused where it was, the name may be free there.
    setPlace: useCallback(
      (parentId: number | null) => {
        forgetTaken();
        dispatch({ type: 'place', parentId, now: placeNow.current });
      },
      [forgetTaken],
    ),
    setColour: useCallback((color: string | null) => dispatch({ type: 'color', color }), []),
    setIcon: useCallback((icon: CategoryIconKey | null) => dispatch({ type: 'icon', icon }), []),
    setTab: useCallback((next: CardTab) => dispatch({ type: 'tab', tab: next }), []),
    setSearch: useCallback((search: string) => dispatch({ type: 'search', search }), []),
  };
}
