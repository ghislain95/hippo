import type { AccessibilityActionEvent, AccessibilityActionInfo } from 'react-native';

import type { MenuAction } from './ContextMenu';

/** What VoiceOver needs of an action. */
export type SpokenAction = Pick<MenuAction, 'key' | 'title' | 'subtitle' | 'onPress' | 'disabled'>;

/**
 * The actions of a context menu offered to VoiceOver too (explore design D4): one list, two
 * outputs, so that every gesture is reached without the long press. A disabled action is listed
 * and does nothing, as in the menu; its reason, when it has one, is part of its name.
 */
export function menuAccessibility(actions: readonly SpokenAction[] = []): {
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
} {
  return {
    accessibilityActions: actions.map(({ key, title, subtitle }) => ({
      name: key,
      label: subtitle === undefined ? title : `${title}, ${subtitle}`,
    })),
    onAccessibilityAction: (event) => {
      const action = actions.find((a) => a.key === event.nativeEvent.actionName);
      if (action !== undefined && !action.disabled) {
        action.onPress();
      }
    },
  };
}
