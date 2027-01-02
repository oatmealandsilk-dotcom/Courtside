import React, { createContext, useContext, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image as ExpoImage } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { ClipVideo } from '@/components/ClipVideo';
import { ZoomableMedia, type HomeRect, type ZoomableMediaHandle } from '@/components/ZoomableMedia';
import { pickFromDevice } from '@/components/MediaPicker';
import type { Answer } from '@/data/types';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, radius, spacing } from '@/theme';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useStandsAside } from '@/lib/modalOpen';
import { useLightStatusWhile } from '@/lib/statusBarStyle';
import { PICTURE_BUTTON } from '@/lib/spoken';
import { show as showToast } from '@/lib/toast';
import { readGif } from '@/features/gifs/gifLink';
import { GifGlyph, GifView, gifSize } from '@/features/gifs/GifView';
import { GifSheet } from '@/features/gifs/GifSheet';
import { gifsOn } from '@/features/gifs/klipy';
import { SwipeArea } from '@/features/navigation/swipePress';

export type ReplyAttachment = NonNullable<Answer['media']>;

/**
 * True for a reply that is surely below the first screen while the page's first draw is going on (the thread page,
 * with taps that answer sooner): its photo, or its clip's still, shows its usual empty frame and the picture goes in a
 * moment later, out of sight. A picture the phone already had was shrunk to size on the phone's main thread as the page
 * was built, about 50 ms a photo on the Simulator, and the slide in could not start until it was done (Nov 4). A reply
 * that may be on the first screen keeps its picture in the first draw, so what slides in looks as it always did.
 */
export const MediaLaterContext = createContext(false);

/**
 * Replying with a photo or a video, the way X does it: a small camera in the
 * reply box, a thumbnail of what you picked with an x to take it off, and
 * the picture or clip under the words once it is posted. Showing beats
 * telling in tennis.
 */
export function AttachButton({ onPick, disabled, color, size = 22 }: { onPick: (media: ReplyAttachment) => void; disabled?: boolean; /** The icon's colour (the brand's, left out) and size: the reply box at the end of threads (inspo/replybox) draws it quieter. */ color?: string; size?: number }) {
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const picked = await pickFromDevice('all');
      if (picked?.uri) onPick({ kind: picked.kind, url: picked.uri, thumb: picked.thumbnailUrl ?? (picked.kind === 'photo' ? picked.uri : undefined) });
    } catch (err) {
      // Closing the library answers null; this is a photo or video that would not open, so it is said rather than nothing happening.
      showToast({ title: 'Couldn’t add photo or video', body: err instanceof Error ? err.message : String(err), icon: 'alert' });
    } finally { setBusy(false); }
  };
  return (
    <Press accessibilityRole="button" accessibilityLabel="Add a photo or video" hitSlop={8} disabled={disabled || busy} onPress={pick} style={{ opacity: disabled ? 0.4 : 1 }}>
      {busy ? <ActivityIndicator size="small" color={colors.brand} /> : <Ionicons name="image-outline" size={size} color={color ?? colors.brand} />}
    </Press>
  );
}

/** A GIF with the reply, beside the photo button: the GIF takes the photo's place. Nothing where GIFs are off. */
export function GifButton({ onPick, color, size = 22 }: { onPick: (media: ReplyAttachment) => void; color?: string; size?: number }) {
  const [open, setOpen] = useState(false);
  if (!gifsOn) return null;
  return (
    <>
      <Press accessibilityRole="button" accessibilityLabel="Add a GIF" hitSlop={8} onPress={() => { Keyboard.dismiss(); setOpen(true); }}>
        <GifGlyph size={size} color={color ?? colors.brand} />
      </Press>
      <GifSheet visible={open} onClose={() => setOpen(false)} onPick={(url) => onPick({ kind: 'photo', url, thumb: url })} />
    </>
  );
}

export function AttachedPreview({ media, onRemove }: { media: ReplyAttachment; onRemove: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return (
    <View style={styles.preview}>
      {media.thumb ? <ExpoImage source={{ uri: readGif(media.thumb)?.uri ?? media.thumb }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <View style={[StyleSheet.absoluteFill, styles.blank]} />}
      {media.kind === 'video' ? <View style={styles.playBadge}><Ionicons name="play" size={12} color="#FFFFFF" /></View> : null}
      <Press accessibilityRole="button" accessibilityLabel={readGif(media.url) ? 'Remove the GIF' : 'Remove the photo or video'} hitSlop={8} onPress={onRemove} style={styles.remove}>
        <Ionicons name="close" size={14} color="#FFFFFF" />
      </Press>
    </View>
  );
}

/**
 * The picture or clip in a posted reply. A clip waits for a tap before it
 * plays, with sound. A photo opens full screen on a tap, growing out of its
 * spot the way a post's photo does; pinch to look closer, swipe to close.
 */
export function ReplyMediaView({ media, of = 'reply', onLongPress }: { media: ReplyAttachment; /** What it is said to be in, to a screen reader: a thread's own photo is not a reply's. */ of?: 'reply' | 'thread'; onLongPress?: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const [playing, setPlaying] = useState(false);
  const [full, setFull] = useState(false);
  // Full screen is black: light status-bar icons over it.
  const fullShown = useLightStatusWhile(full);
  const [home, setHome] = useState<HomeRect | undefined>(undefined);
  const frame = useRef<View>(null);
  const zoom = useRef<ZoomableMediaHandle>(null);
  const later = useContext(MediaLaterContext);
  const close = () => { if (zoom.current) zoom.current.close(); else setFull(false); };
  useStandsAside(full, close);
  const gif = media.kind === 'photo' ? readGif(media.url) : null;
  if (media.kind === 'photo') {
    const open = () => {
      const node = frame.current;
      if (!node) { setFull(true); return; }
      node.measureInWindow((x, y, width, height) => { setHome(width > 0 && height > 0 ? { x, y, width, height, radius: radius.lg } : undefined); setFull(true); });
    };
    return (
      <>
        <Press ref={frame} accessibilityRole={PICTURE_BUTTON} accessibilityLabel={`${gif ? 'GIF' : 'Photo'} ${of === 'thread' ? 'with this thread' : 'in this reply'}. Tap to see it full screen.`} onPress={open} onLongPress={onLongPress} delayLongPress={350} style={[styles.media, gif && [styles.gif, gifSize(gif.ratio, 260, 240)]]}>
          {later ? null : gif ? <GifView gif={gif} style={StyleSheet.absoluteFill} /> : <ExpoImage source={{ uri: media.url }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />}
        </Press>
        <Modal visible={fullShown} transparent animationType="none" statusBarTranslucent onRequestClose={close}><SwipeArea on={false}>
          {/* Its own gesture root: on Android a Modal's pinch and swipe need one (see PostVideo). */}
          <GestureHandlerRootView style={{ flex: 1 }}>
            <ZoomableMedia ref={zoom} home={home} onDismiss={() => { setFull(false); setHome(undefined); }}>
              <ExpoImage source={{ uri: gif?.uri ?? media.url }} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="memory-disk" />
            </ZoomableMedia>
            <Press accessibilityRole="button" accessibilityLabel="Close full screen" onPress={close} hitSlop={4} style={[styles.fullClose, { top: insets.top + 12 }]}>
              <Ionicons name="close" size={22} color="white" />
            </Press>
          </GestureHandlerRootView>
        </SwipeArea></Modal>
      </>
    );
  }
  return (
    <Press accessibilityRole="button" accessibilityLabel={playing ? 'Pause the video' : 'Play the video'} onPress={() => setPlaying((p) => !p)} onLongPress={onLongPress} delayLongPress={350} style={styles.media}>
      {playing ? <ClipVideo uri={media.url} poster={media.thumb} active muted={false} fit="cover" /> : (
        <>
          {media.thumb ? (later ? null : <ExpoImage source={{ uri: media.thumb }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />) : <View style={[StyleSheet.absoluteFill, styles.blank]} />}
          <View style={styles.bigPlay}><Ionicons name="play" size={26} color="#FFFFFF" /></View>
        </>
      )}
    </Press>
  );
}

const styleDefinitions = StyleSheet.create({
  preview: { width: 72, height: 72, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.bgElevated },
  blank: { backgroundColor: colors.surfaceAlt },
  playBadge: { position: 'absolute', left: 6, bottom: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 5, right: 5, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  media: { width: '100%', maxWidth: 420, aspectRatio: 4 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.bgElevated, marginTop: spacing.xs, alignItems: 'center', justifyContent: 'center' },
  // A GIF at its own shape, not the photo's frame.
  gif: { aspectRatio: undefined, maxWidth: undefined },
  fullClose: { position: 'absolute', right: 16, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  bigPlay: { width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', paddingLeft: 3 },
});
