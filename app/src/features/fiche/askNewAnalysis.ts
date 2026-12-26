import { Alert } from 'react-native';

import { newAnalysisQuestion as texts } from './texts';

/** Asks whether a changed note is worth a new analysis, and when (RG-63); null for « Plus tard ». */
export function askNewAnalysis(): Promise<'retry' | 'analyze' | null> {
  return new Promise((resolve) => {
    Alert.alert(texts.title, texts.message, [
      { text: texts.tonight, style: 'default', onPress: () => resolve('retry') },
      { text: texts.now, style: 'default', onPress: () => resolve('analyze') },
      { text: texts.later, style: 'cancel', onPress: () => resolve(null) },
    ]);
  });
}
