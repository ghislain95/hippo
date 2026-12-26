import { Image, Modal, Pressable, StyleSheet, View, type ImageURISource } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/ui/Icon';
import { ModalStatusBar } from '@/ui/statusBar';
import { useTheme } from '@/ui/theme/useTheme';

import { imageTexts } from './texts';

type Props = {
  source: ImageURISource;
  /** What VoiceOver says of the image: the item's title. */
  label: string;
  visible: boolean;
  onClose: () => void;
};

/** An image full screen, whole, with its close button (G5, design D15). */
export function ImageViewer({ source, label, visible, onClose }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      testID="image-viewer"
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <ModalStatusBar />
      <View style={[styles.viewer, { backgroundColor: theme.colors.background }]}>
        <Image
          testID="item-image-full"
          accessible
          accessibilityRole="image"
          accessibilityLabel={label}
          source={source}
          resizeMode="contain"
          style={styles.image}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={imageTexts.close}
          onPress={onClose}
          style={[
            styles.close,
            {
              top: insets.top + theme.spacing.sm,
              right: theme.spacing.lg,
              minWidth: theme.sizes.target,
              minHeight: theme.sizes.target,
              borderRadius: theme.radius.pill,
              backgroundColor: theme.colors.surface,
            },
          ]}
        >
          <Icon name="xmark" size="body" color="text" />
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  viewer: {
    flex: 1,
  },
  image: {
    flex: 1,
  },
  close: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
  },
});
