import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native';

import type { MenuAction } from './ContextMenu';

/**
 * The actions of a context menu offered to VoiceOver too (explore design D4): one list, two
 * outputs, so that every gesture is reached without the long press. A disabled action is listed
 * and does nothing, as in the menu.
 */
export function menuAccessibility(actions: MenuAction[]): {
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
} {
  return {
    accessibilityActions: actions.map((action) => ({ name: action.key, label: action.title })),
    onAccessibilityAction: (event) => {
      const action = actions.find((a) => a.key === event.nativeEvent.actionName);
      if (action !== undefined && !action.disabled) {
        action.onPress();
      }
    },
  };
}
