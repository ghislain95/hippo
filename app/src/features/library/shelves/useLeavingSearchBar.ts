import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

/** Long enough for iOS to have shown the screen: told before, it would open without its bar. */
const SHOWN_MS = 300;
/** Long enough for the header to change in a later transaction than the bar. */
const APPLIED_MS = 100;

/**
 * The search bar of the shelves is there when they open, then leaves as they scroll: UIKit's
 * `hidesSearchBarWhenScrolling`, false at first, true once the screen has appeared. It is
 * translucent: kept, it mixes its text with that of the rows under it.
 *
 * `react-native-screens` 4.31.0 only stores a change of the bar's prop (`RNSSearchBar.mm`,
 * `setHideWhenScrolling:`) and gives it to UIKit the next time it applies the header
 * (`RNSScreenStackHeaderConfig.mm`, `updateViewController:`), which a change of the bar alone does
 * not cause. So the header changes too (`applied`), after the bar and not with it: Fabric updates
 * a parent before its children. Without that second step, the bar stays until the next time the screen
 * is shown, and nothing else is lost (library-shelves design D4).
 */
export function useLeavingSearchBar(): { leaves: boolean; applied: boolean } {
  const focused = useIsFocused();
  const [step, setStep] = useState<'shown' | 'leaves' | 'applied'>('shown');

  useEffect(() => {
    if (!focused || step === 'applied') {
      return;
    }
    const [next, delay] =
      step === 'shown' ? (['leaves', SHOWN_MS] as const) : (['applied', APPLIED_MS] as const);
    const timer = setTimeout(() => setStep(next), delay);
    return () => clearTimeout(timer);
  }, [focused, step]);

  return { leaves: step !== 'shown', applied: step === 'applied' };
}
