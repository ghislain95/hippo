// The bar of an event, alone: what the screen gives it, and an event it changes when it is touched.
// Fictitious titles and media only. Imported by tests only.
import { act, fireEvent, screen } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { Dimensions, StyleSheet } from 'react-native';

import type { FollowState } from '@/features/follow/view';
import { anEditionStory } from '@/features/offline/__fixtures__/builders';
import type { KeptItem } from '@/features/offline/kept';
import { ToastProvider, useToast } from '@/ui/Toast';

import { ActionBar } from '../ActionBar';
import { cardActions } from '../cardActions';
import { articlesOf } from '../stories';
import { storyActions, type ActionInput, type StoryAction } from '../storyActions';
import { useActing } from '../useActing';

const story = anEditionStory({ title: 'Arvenel' });
const [named] = articlesOf(story);

export const keptItem: KeptItem = {
  itemId: 'I1',
  fromEdition: true,
  linkOnly: false,
  hasFiche: false,
  failed: false,
  submitted: false,
  isPrivate: false,
  undoable: true,
};
export const keptAs = (item: KeptItem): ActionInput['kept'] => ({
  named: named!,
  page: { url: named!.article.url, item, capture: null },
});
export const FOLLOWED: FollowState = { kind: 'followed', id: 'F1', detail: 'Depuis hier' };

const input = (state: Partial<ActionInput> = {}): ActionInput => ({
  story,
  markable: true,
  state: { read: true, dismissed: false },
  kept: null,
  offline: false,
  follow: { kind: 'notFollowed', resume: null },
  ...state,
});

/** What the event is once this action was done to it. */
function after(state: ActionInput, { key }: StoryAction): ActionInput {
  const { read, dismissed } = state.state;
  switch (key) {
    case 'keep':
      return { ...state, kept: keptAs(keptItem) };
    case 'unkeep':
      return { ...state, kept: null };
    case 'follow':
      return { ...state, follow: FOLLOWED };
    case 'unfollow':
      return { ...state, follow: { kind: 'notFollowed', resume: 'F1' } };
    case 'read':
    case 'unread':
      return { ...state, state: { read: key === 'read', dismissed } };
    case 'dismiss':
    case 'putBack':
      return { ...state, state: { read, dismissed: key === 'dismiss' } };
  }
}

export type BarOptions = {
  state?: Partial<ActionInput>;
  storyKey?: string;
  waits?: boolean;
  gone?: boolean;
  seen?: boolean;
  /** Told of each action asked for; it answers as `useStoryActions` does. */
  run: jest.Mock<Promise<boolean>, [StoryAction, { quiet?: boolean }?]>;
  /** A message is shown. */
  saying?: boolean;
};

function Message() {
  const show = useToast();
  useEffect(() => show({ text: 'Gardée.' }), [show]);
  return null;
}

/** The bar on an event that its actions change. */
export function Bar({
  state,
  run,
  storyKey = 'a',
  waits,
  seen = true,
  saying = false,
  ...props
}: BarOptions) {
  const [event, setEvent] = useState(() => input(state));
  const { counts, press } = useActing({
    storyKey,
    waits,
    run: async (action, options) => {
      const done = await run(action, options);
      if (done) {
        setEvent((before) => after(before, action));
      }
      return done;
    },
  });
  return (
    <ToastProvider>
      {saying ? <Message /> : null}
      <ActionBar
        actions={cardActions(storyActions(event), { story, stopped: true })}
        counts={counts}
        onPress={(one) => void press(one)}
        seen={seen}
        height={80}
        onHeight={() => undefined}
        {...props}
      />
    </ToastProvider>
  );
}

/** As the one of `useStoryActions`, where what cannot be done is not; or what `does` answers. */
export const aRun = (
  does: (action: StoryAction) => Promise<boolean> = async ({ reason }) => reason === null,
): BarOptions['run'] => jest.fn((action) => does(action));

const window = Dimensions.get('window');
/** The text size of iOS; without one, that of jest again. */
export const setFontScale = (fontScale = window.fontScale) =>
  act(async () => Dimensions.set({ window: { ...window, fontScale } }));

export const button = (name: string | RegExp) => screen.getByRole('button', { name });
export const words = () =>
  screen.getAllByRole('button').map((one) => String(one.props.accessibilityLabel).split(',')[0]);
export const styleOf = (node: ReturnType<typeof button>) =>
  StyleSheet.flatten(node.props.style) as Record<string, unknown>;

export async function touch(name: string | RegExp): Promise<void> {
  await fireEvent.press(button(name));
  await act(async () => undefined);
}
