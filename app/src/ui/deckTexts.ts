/** What a pile of cards says of its place, in the review and in « À lire ». */

/** To the next card. */
export const NEXT_CARD = 'Suivante';

/** What follows the place of the card: the number before it rolls. */
export const ofCards = (count: number) => ` sur ${count}`;

/** The place of the card shown: « 3 sur 12 ». */
export const placeOfCard = (place: number, count: number) => `${place}${ofCards(count)}`;
