import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { actionFor, itemActions, type ItemAction } from '@/features/item-actions/itemActions';
import { useItemRunner } from '@/features/item-actions/useItemRunner';
import type { LibraryEntry } from '@/features/offline/queries';
import type { ItemGestures } from '@/features/offline/useGestures';
import { categoryFill } from '@/ui/colour';
import { placeOfCard } from '@/ui/deckTexts';
import { CardDeck, NOT_MEASURED, type Sides } from '@/ui/motion/CardDeck';
import { ElasticReveal } from '@/ui/motion/ElasticReveal';
import { movements } from '@/ui/motion/movements';
import { FAN_ROOM } from '@/ui/motion/pile';
import type { ScrollPosition } from '@/ui/motion/scroll';
import { useFan } from '@/ui/motion/useFan';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { CardButtons, REST_MS } from './CardButtons';
import { ItemCard } from './ItemCard';
import type { PileCard, Way } from './pileOrder';
import type { ReadingPileState } from './useReadingPile';

type Props = {
  pile: ReadingPileState;
  /** The action of each side of a swipe (RG-137). */
  gestures: ItemGestures;
  /** How far the page is scrolled. */
  position: ScrollPosition;
  /** The button of an action is pressed (`ReadingBlock` takes no touch for a moment). */
  onButton: () => void;
};

type Card = PileCard<LibraryEntry>;

/**
 * The cards of « À lire » as one pile (RG-100, today-pile design D1 to D5): the deck of the review, with the
 * gestures of the setting (RG-137), and the buttons once, under it, for the card in front. An action that
 * takes the item out sends its card off by its side, and brings it back when the iPhone did not keep it, or
 * by « Annuler ». The pile fans out as it comes up the screen.
 */
export function ReadingPile({ pile, gestures, position, onButton }: Props) {
  const theme = useTheme();
  const accessibilitySize = useAccessibilityTextSize();
  const reducedMotion = useReducedMotion();
  const fansOut = !accessibilitySize && !reducedMotion;
  const { cards, front, place, focus, pass, bring, touch } = pile;
  const run = useItemRunner();
  const [box, setBox] = useState(NOT_MEASURED);
  /** The height of the pile and its buttons. */
  const [height, setHeight] = useState(0);
  const { fan, onLayout } = useFan();
  // Kept once the pile is down to one card: nothing moves under the finger that took the other.
  const [hadOthers, setHadOthers] = useState(place !== null);
  if (place !== null && !hadOthers) {
    setHadOthers(true);
  }
  const { letGo, onLetGo, onTouch } = useLetGo();

  const actionsOf = ({ summary }: LibraryEntry): Record<Way, ItemAction | null> => {
    const actions = itemActions(summary);
    return {
      right: actionFor(actions, gestures.right),
      left: actionFor(actions, gestures.left),
    };
  };
  /** Does an action of the card in front, which goes off by this side when it takes the item out. */
  const act = async (card: Card, action: ItemAction | null, side: Way, undoAfter?: number) => {
    if (action === null) {
      return;
    }
    const { id } = card.entry.summary;
    if (!action.leaves) {
      await run(id, action, { undoAfter });
      return;
    }
    pass(id, side, true);
    if (!(await run(id, action, { undoAfter, onUndo: () => bring(id) }))) {
      bring(id);
    }
  };
  const onSide = (side: Way) => (card: Card) => {
    const action = actionsOf(card.entry)[side];
    if (action !== null && !action.leaves) {
      onLetGo(card.entry);
    }
    void act(card, action, side);
  };
  /** From the menu or VoiceOver: by the side of its swipe, if it has one. */
  const sideOf = (card: Card, { key }: ItemAction): Way => {
    const { right, left } = actionsOf(card.entry);
    return left?.key === key && right?.key !== key ? 'left' : 'right';
  };
  // As a page that is turned.
  const next = ({ entry }: Card) => pass(entry.summary.id, 'left', false);
  const card = cards[front];

  return (
    <ElasticReveal testID="reading-part" onLayout={onLayout}>
      <View
        testID="reading-room"
        // The last card gone, its room stays until the copy says that nothing is left.
        style={{ minHeight: card === undefined ? height : undefined }}
        onLayout={({ nativeEvent: { layout } }) => {
          if (card !== undefined) {
            setHeight(layout.height);
          }
        }}
      >
        <View style={{ paddingTop: fansOut && hadOthers ? FAN_ROOM : 0 }}>
          <CardDeck
            testName="reading"
            cards={cards}
            front={front}
            position={position}
            box={box}
            onBox={setBox}
            sidesOf={({ entry }) =>
              sidesOf(actionsOf(letGo?.summary.id === entry.summary.id ? letGo : entry))
            }
            goalOf={({ way }) => (way === 'left' ? 'left' : null)}
            onRight={onSide('right')}
            onLeft={onSide('left')}
            onTouch={(touched) => {
              touch(touched.key);
              onTouch();
            }}
            onRelease={() => touch(null)}
            fan={fan}
            colourOf={({ entry: { category } }) =>
              category === null ? theme.colors.soft : categoryFill(category.color).fill
            }
            renderCard={(shown) => (
              <ItemCard
                entry={shown.entry}
                place={place === null ? undefined : placeOfCard(place.place, place.count)}
                takesFocus={shown.key === focus}
                onAction={(action) => void act(shown, action, sideOf(shown, action))}
                onNext={place === null ? undefined : () => next(shown)}
              />
            )}
            renderEnd={() => null}
          />
        </View>
        {card === undefined ? null : (
          <CardButtons
            sides={actionsOf(card.entry)}
            place={place}
            onPress={(action, side) => {
              onButton();
              void act(card, action, side, REST_MS);
            }}
            onNext={() => next(card)}
          />
        )}
      </View>
    </ElasticReveal>
  );
}

/** What a card says under a finger: the word and the colour of the action of each side. */
function sidesOf({ right, left }: Record<Way, ItemAction | null>): Sides {
  const side = (action: ItemAction | null) =>
    action && { word: action.word, color: action.colour, leaves: action.leaves };
  return { right: side(right), left: side(left) };
}

/**
 * The item as it was when its card was let go to a side where it stays, while the card comes back: pinned
 * meanwhile, « Épingler » would turn into « Ne plus épingler » under the eyes. Forgotten at the next touch.
 */
function useLetGo() {
  const [letGo, onLetGo] = useState<LibraryEntry | null>(null);
  useEffect(() => {
    if (letGo === null) {
      return;
    }
    const timer = setTimeout(() => onLetGo(null), 2 * movements.leave.duration);
    return () => clearTimeout(timer);
  }, [letGo]);
  return { letGo, onLetGo, onTouch: () => onLetGo(null) };
}
