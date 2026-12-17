import { useNavigation, usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import { formTexts } from './texts';

type State = {
  /** It holds what closing would lose. */
  holds: boolean;
  /** It waits for its answer: it closes itself once it has it. */
  sending: boolean;
};

/**
 * Closing a sheet that holds something, by « Annuler » or by pulling it down, asks first. Answers
 * how to leave it without being asked, once it was sent.
 */
export function useLeaving({ holds, sending }: State): (go: () => void) => void {
  const navigation = useNavigation();
  const [leaving, setLeaving] = useState(false);
  const asking = useRef(false);
  const letClose = usePreventRemove((holds || sending) && !leaving, ({ repeat }) => {
    // One question at a time, and none while it is being sent.
    if (sending || asking.current) {
      return;
    }
    asking.current = true;
    Alert.alert(formTexts.abandon, undefined, [
      {
        text: formTexts.goOn,
        style: 'cancel',
        onPress: () => {
          asking.current = false;
        },
      },
      {
        text: formTexts.abandonVerb,
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });
  return (go) => {
    setLeaving(true);
    letClose();
    if (navigation.isFocused()) {
      go();
    }
  };
}
