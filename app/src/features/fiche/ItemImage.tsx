import { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useSyncSelector } from '@/features/offline/useSyncState';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { assetSource } from './imageSource';
import { ImageViewer } from './ImageViewer';
import { imageTexts } from './texts';

type Asset = components['schemas']['Asset'];

/** Without its size (HEIC, WebP), an image is shown in this ratio, whole. */
const DEFAULT_RATIO = 4 / 3;

/**
 * The image of an image item, on top of its fiche (G5, design D15): loaded on demand with the
 * token; not loaded, it says so, and is asked again once the network is back; pressed, it is
 * shown full screen (RG-45).
 */
export function ItemImage({ asset, label }: { asset: Asset; label: string }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  // Not loaded offline, it is asked again once the network is back: a sync left « offline ».
  const offline = useSyncSelector((state) => state.kind === 'offline');
  const [wasOffline, setWasOffline] = useState(offline);
  if (offline !== wasOffline) {
    setWasOffline(offline);
    if (!offline) {
      setFailed(false);
    }
  }
  const [full, setFull] = useState(false);
  const source = useMemo(() => assetSource(asset.id), [asset.id]);
  const ratio =
    asset.width !== null && asset.height !== null && asset.width > 0 && asset.height > 0
      ? asset.width / asset.height
      : DEFAULT_RATIO;

  if (failed) {
    return (
      <View
        style={[
          styles.missing,
          {
            gap: theme.spacing.sm,
            padding: theme.spacing.xl,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        <Icon name="photo" size="heading" />
        <ThemedText size="callout" color="textMuted">
          {imageTexts.unavailable}
        </ThemedText>
      </View>
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={imageTexts.enlarge}
        onPress={() => setFull(true)}
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <Image
          testID="item-image"
          source={source}
          resizeMode="contain"
          onError={() => setFailed(true)}
          style={[
            styles.image,
            {
              aspectRatio: ratio,
              borderRadius: theme.radius.card,
              backgroundColor: theme.colors.surface,
            },
          ]}
        />
      </Pressable>
      <ImageViewer source={source} label={label} visible={full} onClose={() => setFull(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  image: {
    width: '100%',
  },
  missing: {
    alignItems: 'center',
  },
});
