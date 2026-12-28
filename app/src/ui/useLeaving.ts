import { useNavigation, usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

type State = {
  /** It holds what closing would lose. */
  holds: boolean;
  /** It cannot be closed while it waits for its answer: it closes itself once it has it. */
  sending?: boolean;
};

/** Asks before what was written is dropped: `drop`, or `stay` where one was. */
export function askAbandon(drop: () => void, stay: () => void = () => undefined): void {
  Alert.alert('Abandonner tes changements ?', undefined, [
    { text: 'Continuer', style: 'cancel', onPress: stay },
    { text: 'Abandonner', style: 'destructive', onPress: drop },
  ]);
}

/**
 * Closing a sheet that holds something, by « Annuler » or by pulling it down, asks first. Answers
 * how to leave it without being asked, once it was sent.
 */
export function useLeaving({ holds, sending = false }: State): (go: () => void) => void {
  const navigation = useNavigation();
  const [leaving, setLeaving] = useState(false);
  const asking = useRef(false);
  const letClose = usePreventRemove((holds || sending) && !leaving, ({ repeat }) => {
    // One question at a time, and none while it is being sent.
    if (sending || asking.current) {
      return;
    }
    asking.current = true;
    askAbandon(
      () => {
        setLeaving(true);
        repeat();
      },
      () => {
        asking.current = false;
      },
    );
  });
  return (go) => {
    setLeaving(true);
    letClose();
    if (navigation.isFocused()) {
      go();
    }
  };
}
