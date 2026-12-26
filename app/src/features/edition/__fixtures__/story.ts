// What the scenarios of the screen of an event read of it: the event in front, its place, the marks
// that wait. Used by tests only.
import { within } from 'expo-router/testing-library';

import { writeAnswers } from '@/testing/fakeWrites';
import { textOf, topBarItems, type App, type AppOptions } from '@/testing/renderApp';

import { top } from './edition';

export const GONE = "Cette édition n'est plus disponible.";

/** A server that does not answer the writes either. */
export const silent: AppOptions['writes'] = (writes) => {
  writes.fallback = () => writeAnswers.noAnswer();
};

/** The marks waiting in the queue. */
export const queued = async (app: App) =>
  (await app.marks.all()).map(({ storyId, field, value }) => ({ storyId, field, value }));

/** These events, read, as `queued` has them. */
export const readOf = (...ids: number[]) =>
  ids.map((storyId) => ({ storyId, field: 'read', value: true }));

/**
 * The item at the right of the bar: what VoiceOver says it does, without the event it names, and
 * its symbol, the bar drawing the icon alone.
 */
export const barText = () =>
  topBarItems('today').map(
    ({ accessibilityLabel, sfSymbolName }) =>
      `${accessibilityLabel?.split(',')[0]} (${sfSymbolName})`,
  );

/** The title of the event shown, as a header. */
export const titleShown = () =>
  top()
    .getAllByRole('header')
    .find((node) => node.props.accessibilityLabel !== undefined)!;
export const shownTitle = () => String(titleShown().props.accessibilityLabel);

/** « 3 sur 9 » at the bottom; null without it. */
export const placeShown = () => {
  const bar = top().queryByTestId('story-pager');
  const place = bar === null ? null : within(bar).queryByText(/ sur /);
  return place === null ? null : textOf(place);
};

export const pager = (name: 'Précédente' | 'Suivante') =>
  within(top().getByTestId('story-pager')).queryByRole('button', {
    name: new RegExp(`^${name}, `),
  });
