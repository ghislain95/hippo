import { useCallback, useRef } from 'react';

/**
 * A field that a choice has just emptied: as its keyboard closes, iOS tells once more the word it was
 * correcting, and the search would come back (seen on the simulator, iOS 27). What it tells is heard again
 * once it is typed in again.
 */
export function useSettledField(onChange: (text: string) => void) {
  const settled = useRef(false);
  return {
    /** A choice was made: the field is emptied, and its keyboard closes. */
    settle: useCallback(() => {
      settled.current = true;
    }, []),
    onFocus: useCallback(() => {
      settled.current = false;
    }, []),
    onChangeText: useCallback(
      (text: string) => {
        if (!settled.current) {
          onChange(text);
        }
      },
      [onChange],
    ),
  };
}
