import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, KeyboardAvoidingView, Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { ShadeGradient } from '@/components/ui/ShadeGradient';
import { Press } from '@/components/Press';
import { TextBox } from '@/components/ui/TextBox';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack, useStillInFront } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { show as showToast } from '@/lib/toast';
import { BLOCKED_WORDS_NOTE } from '@/features/hiddenWords/hiddenWords';
import { refusedAsTyped } from '@/features/hiddenWords/refusedAsTyped';
import { useLightStatusWhileFocused } from '@/lib/statusBarStyle';
import { InstantsGate } from '@/features/stories/InstantsGate';
import { useApp } from '@/store/AppContext';
import { buttonShape, colors, radius, spacing, typography, font } from '@/theme';

const COUNTDOWN = 5;

/**
 * An instant: one photo, taken right after you play — the way a Strava
 * activity closes a run. A five-second count, and a retake if you want one.
 *
 * The camera opens, a five-second count runs, the shutter fires on its own.
 * There is no capture button and no second try — what the camera saw at zero
 * is the hit. The only choice afterwards is whether to post it.
 */
/** Flips a picture left-to-right in the browser and returns it as a data URL. */
function mirrorPhoto(uri: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(uri); return; }
      ctx.translate(canvas.width, 0); ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => resolve(uri);
    img.src = uri;
  });
}

/** Only while Instants are on (features/stories/instantsSwitch); otherwise to the Feed. */
export default function HitRoute() {
  return <InstantsGate><Hit /></InstantsGate>;
}

function Hit() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { actions } = useApp();
  // The camera is black: the clock and battery go light over it.
  useLightStatusWhileFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [failed, setFailed] = useState('');
  const flash = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) requestPermission();
  }, [permission, requestPermission]);

  // The count starts the moment the camera is live, not on a tap.
  useEffect(() => {
    if (!ready || shot || count !== null) return;
    setCount(COUNTDOWN);
  }, [ready, shot, count]);

  useEffect(() => {
    if (count === null || shot) return;
    if (count === 0) {
      void capture();
      return;
    }
    haptics.tap();
    pulse.setValue(1.08);
    Animated.spring(pulse, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 0 }).start();
    const timer = setTimeout(() => setCount((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, shot]);

  const capture = async () => {
    try {
      Animated.sequence([
        Animated.timing(flash, { toValue: 1, duration: 60, useNativeDriver: true }),
        Animated.timing(flash, { toValue: 0, duration: 260, useNativeDriver: true }),
      ]).start();
      haptics.reward();
      // Android too lets the camera finish the photo (Oct 5): skipping that step
      // handed back the raw shot, un-mirrored and, on some front cameras
      // (Samsung, Sony), lying on its side. A touch slower, and right.
      const photo = await camera.current?.takePictureAsync({ quality: 0.85 });
      if (!photo?.uri) throw new Error('The camera did not return a photo.');
      // What you saw is what you get: the preview is a mirror, so the saved
      // photo is mirrored the same way. The phone does this itself; the
      // browser hands back the un-mirrored frame, so it is flipped here.
      setShot(Platform.OS === 'web' ? await mirrorPhoto(photo.uri) : photo.uri);
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'Couldn’t take the photo.');
    }
  };

  // The photo is the instant. A line to go with it and Post live right here,
  // over the picture, the way a story is sent — no second page.
  const [caption, setCaption] = useState('');
  const [posting, setPosting] = useState(false);
  const inFront = useStillInFront();
  // Posted, with another page over this one by then: Cancel and Retake work again when it is back in front.
  const up = useRef(false);
  // The line as it is once it has been looked at, not as it was at the tap.
  const line = useRef(caption);
  line.current = caption;
  const post = () => {
    if (!shot || posting) return;
    setPosting(true);
    // Words CourtSide refuses (migration 117) are said before the photo goes up, and the line stays to change.
    void refusedAsTyped(actions.wordsRefused, () => [line.current]).then((refused) => {
      if (refused) {
        setPosting(false);
        haptics.reject();
        showToast({ title: BLOCKED_WORDS_NOTE, body: 'Change them and post again.', icon: 'alert-circle-outline', long: true });
        return;
      }
      actions.addStory({ caption: line.current.trim() || undefined, imageUrl: shot, mediaLabel: 'Instant', thumbnailUrl: shot });
      up.current = true;
      // Back to the tabs, on Home ('/' is also the splash screen's address). Left with Back meanwhile, it posts, and the
      // page you went to stays, as Ask a coach's.
      if (inFront()) router.dismissTo('/(tabs)');
    });
  };
  // Another go: the count starts again the moment the camera is back.
  // The camera is drawn afresh after the photo, so the count waits for it to say it is ready again: started on the
  // old camera's "ready", it could reach zero before the new one could take a picture.
  // Not once Post is tapped, nor Cancel: the photo thrown away was posted all the same (sweep Dec 29).
  const retake = () => { if (posting && !up.current) return; up.current = false; setPosting(false); setShot(null); setReady(false); setCount(null); };

  if (!permission) return <View style={styles.root} />;
  // An iPhone or iPad, the camera never asked yet (Apple's 5.1.1(iv), build 22 review, Nov 12): Apple's own camera
  // question is up at once (the effect above), with nothing of CourtSide's own (no Allow, no Not now) before or behind
  // it. Only a refusal shows the page below, with Open Settings.
  if (Platform.OS === 'ios' && !permission.granted && permission.canAskAgain) return <View style={styles.root} />;

  if (!permission.granted) {
    return (
      // Quiet, the way a phone's own camera prompt looks: an outline icon,
      // plain white words, one small white button, and Not now under it.
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
          <Press accessibilityRole="button" accessibilityLabel="Close" onPress={() => goBack()} hitSlop={8} style={styles.iconButton}>
            <Ionicons name="close" size={24} color="white" />
          </Press>
        </View>
        <View style={styles.gate}>
          <Ionicons name="camera-outline" size={30} color="rgba(255,255,255,0.7)" />
          <Text style={styles.gateTitle}>Allow camera access</Text>
          {/* What an instant is lives on the Instant option in the Create box; here it only says why the camera is asked for. */}
          <Text style={styles.gateBody}>CourtSide uses it to take your Instant.</Text>
          <Press
            accessibilityRole="button"
            accessibilityLabel={permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
            onPress={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
            style={styles.gateAllow}
          >
            <Text style={styles.gateAllowText}>{permission.canAskAgain ? 'Allow camera' : 'Open Settings'}</Text>
          </Press>
          <Press accessibilityRole="button" accessibilityLabel="Not now" onPress={() => goBack()} hitSlop={8}>
            <Text style={styles.gateLaterText}>Not now</Text>
          </Press>
        </View>
      </View>
    );
  }

  if (shot) {
    return (
      <View style={styles.root}>
        <Image source={{ uri: shot }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel="Your Instant" />
        <ShadeGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} pointerEvents="none" style={styles.scrimTop} />
        <ShadeGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)']} pointerEvents="none" style={styles.scrimBottom} />
        <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
          <Press accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => { if (!posting || up.current) goBack(); }} hitSlop={4} style={styles.iconButton}>
            <Ionicons name="close" size={24} color="white" />
          </Press>
          <Press accessibilityRole="button" accessibilityLabel="Retake" hitSlop={4} onPress={retake} style={styles.retake}>
            <Ionicons name="refresh" size={16} color="white" />
            <Text style={styles.retakeText}>Retake</Text>
          </Press>
        </View>
        {/* Only the line and Post rise with the keyboard (as padding, which moves nothing that is pinned to the foot): they lay
            under the keys while you typed. The photo stays where it is. */}
        <KeyboardAvoidingView pointerEvents="box-none" behavior={Platform.OS === 'web' ? undefined : 'padding'} style={styles.lift}>
          <View style={[styles.bottom, styles.bottomLifted, { paddingBottom: insets.bottom + spacing.md }]}>
            <TextBox
              value={caption}
              onChangeText={setCaption}
              placeholder="Say something…"
              placeholderTextColor="rgba(255,255,255,0.6)"
              maxLength={120}
              returnKeyType="done"
              accessibilityLabel="A line to go with it"
              style={styles.caption}
            />
            <View style={styles.actions}>
              <View style={styles.hours}><Ionicons name="time-outline" size={13} color="rgba(255,255,255,0.85)" /><Text style={styles.hoursText}>On the feed for 24 hours</Text></View>
              <Press accessibilityRole="button" accessibilityLabel="Post Instant" accessibilityState={{ disabled: posting }} disabled={posting} onPress={post} style={[styles.post, posting && { opacity: 0.6 }]}>
                <Text style={styles.postText}>Post</Text>
                <Ionicons name="arrow-forward" size={17} color={colors.bg} />
              </Press>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {Platform.OS === 'web' ? <style>{'#hit-camera video { object-fit: contain !important; background: #000; }'}</style> : null}
      <CameraView
        ref={camera}
        nativeID="hit-camera"
        style={StyleSheet.absoluteFill}
        facing="front"
        mirror
        onCameraReady={() => setReady(true)}
        onMountError={(e) => setFailed(e.message)}
      />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'white', opacity: flash }]} />
      <View style={[styles.topBar, { top: insets.top + spacing.sm }]}>
        <Press accessibilityRole="button" accessibilityLabel="Cancel" onPress={() => goBack()} hitSlop={4} style={styles.iconButton}>
          <Ionicons name="close" size={24} color="white" />
        </Press>
        {/* The word alone in a quiet frosted pill: the cartoon ball read as childish (Oct 2). */}
        <View style={styles.retake}><Text style={styles.retakeText}>Instant</Text></View>
      </View>
      <View style={styles.centre} pointerEvents="none">
        {failed ? (
          <Text style={[styles.note, { color: 'white' }]}>{failed}</Text>
        ) : count === null ? (
          <Text style={styles.getReady}>Getting the camera ready…</Text>
        ) : count > 0 ? (
          <Animated.Text allowFontScaling={false} style={[styles.count, { transform: [{ scale: pulse }] }]}>{count}</Animated.Text>
        ) : null}
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.xl }]} pointerEvents="none">
        <Text style={styles.hint}>{count === null ? '' : 'Snap it at zero. You can retake it after.'}</Text>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
    // On a computer the shell keeps its sidebar; the camera should own the window.
    ...(Platform.OS === 'web' ? ({ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100 } as unknown as object) : null),
  },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  title: { ...typography.title, color: colors.text },
  gate: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, maxWidth: 380, width: '100%', alignSelf: 'center' },
  gateTitle: { fontSize: 17, ...font('600'), color: 'white', textAlign: 'center', marginTop: spacing.md },
  gateBody: { fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.55)', textAlign: 'center', maxWidth: 300, marginTop: 6 },
  gateAllow: { marginTop: spacing.lg, paddingVertical: 10, paddingHorizontal: 20, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: 'white' },
  gateAllowText: { fontSize: 14, ...font('600'), color: '#000' },
  gateLaterText: { fontSize: 14, ...font('500'), color: 'rgba(255,255,255,0.55)', marginTop: spacing.md },
  note: { ...typography.small, color: colors.textMuted, textAlign: 'center', lineHeight: 20 },
  topBar: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  retake: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.38)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' },
  retakeText: { ...typography.smallStrong, color: 'white', letterSpacing: 0.3 },
  hours: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  hoursText: { ...typography.small, color: 'rgba(255,255,255,0.85)' },
  count: { fontSize: 140, ...font('700'), color: 'white', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 18 },
  getReady: { ...typography.body, color: 'white' },
  hint: { ...typography.small, color: 'rgba(255,255,255,0.8)', textAlign: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.lg, gap: spacing.md },
  lift: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  bottomLifted: { position: 'relative' },
  scrimTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 140 },
  scrimBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 260 },
  caption: { ...typography.body, fontSize: 17, color: 'white', paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.4)' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  discard: { paddingVertical: spacing.md, paddingHorizontal: spacing.sm },
  discardText: { ...typography.bodyStrong, color: 'white' },
  post: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 22, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text },
  postText: { ...typography.bodyStrong, color: colors.bg },
});
