import { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import type { components } from '@/api/schema.gen';
import { useFailedImage } from '@/features/offline/useFailedImage';
import { Icon } from '@/ui/Icon';
import { Pressable } from '@/ui/motion/Pressable';
import { ON_PICTURE } from '@/ui/onPicture';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';

import { assetSource } from './imageSource';
import { ImageViewer } from './ImageViewer';
import { imageTexts } from './texts';

type Asset = components['schemas']['Asset'];

/** Without its size (HEIC, WebP), an image is shown in this ratio, whole. */
const DEFAULT_RATIO = 4 / 3;

/** Of the place kept for an image that is not loaded: a square, as the share preview of a post. */
const TALLEST_PLACE = 1;

/**
 * The image of an item, on top of its fiche: the one captured (G5, design D15), or the share preview
 * of a post of Reddit (RG-154). Loaded on demand with the token; not loaded, it says so, and is
 * asked again after the next sync that succeeds; pressed, it is shown full screen (RG-45).
 */
export function ItemImage({ asset, label }: { asset: Asset; label: string }) {
  const theme = useTheme();
  const [failed, onError] = useFailedImage();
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
          { borderRadius: theme.radius.card, backgroundColor: theme.colors.surface },
        ]}
      >
        {/* The place of the image, so that it comes back without moving the text (RG-76), but never
            taller than a square: offline, a long screenshot would leave an empty screen before the
            text. A sibling of what is said, laid over it, and not its frame: a text taller than the
            place is not cut. */}
        <View
          testID="item-image-place"
          style={[styles.image, { aspectRatio: Math.max(ratio, TALLEST_PLACE) }]}
        />
        <View
          testID="item-image-missing"
          style={[styles.said, { gap: theme.spacing.sm, padding: theme.spacing.xl }]}
        >
          <Icon name="photo" size="heading" />
          <ThemedText size="callout" color="textMuted">
            {imageTexts.unavailable}
          </ThemedText>
        </View>
      </View>
    );
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={imageTexts.enlarge}
        onPress={() => setFull(true)}
        drop={ON_PICTURE}
        // Round as the image: its drop is cut like it.
        style={({ pressed }) => ({ borderRadius: theme.radius.card, opacity: pressed ? 0.6 : 1 })}
      >
        <Image
          testID="item-image"
          source={source}
          resizeMode="contain"
          onError={onError}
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
    flexDirection: 'row',
  },
  said: {
    alignItems: 'center',
    marginLeft: '-100%',
    width: '100%',
  },
});
