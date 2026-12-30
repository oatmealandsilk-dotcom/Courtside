import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { catchSecondTap } from '@/components/ConfirmHost';
import { CourtSpinner } from '@/components/CourtSpinner';
import { MediaEditor } from '@/components/MediaEditor';
import { pickPostMedia, type PickedMedia } from '@/components/MediaPicker';
import { EmptyState, Screen } from '@/components/ui';
import { isLocalMedia } from '@/data/remote';
import { CAROUSEL_MAX, slidesOf } from '@/features/compose/carousel';
import { firstFrameAt } from '@/features/compose/firstFrame';
import { askMediaSource, fromSourceMany, type MediaSource } from '@/features/compose/mediaSource';
import { PhotosStep } from '@/features/compose/PhotosStep';
import { PhotoPlace } from '@/features/compose/SessionPhotoTop';
import { autoPostPhotoPage, sayNeedsWords, takePicked } from '@/features/posts/addPhotos';
import { hasMedia, hasMoreThanMedia, type PostMediaChange } from '@/features/posts/postMedia';
import { confirm } from '@/lib/confirm';
import { AskBeforeLeaving, goBack } from '@/lib/goBack';
import { holdLightStatusBar } from '@/lib/statusBarStyle';
import { wayOn } from '@/lib/wayOn';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { TextScale, buttonShape, colors, spacing, typography } from '@/theme';

/** The feed's picture shape: 4 wide, 5 tall (as the New post page frames a photo). */
const POST_RATIO = 4 / 5;

/**
 * A post's photos after it is up (Dec 18, owner, on Ambrose asking how to add a photo to a practice already posted:
 * "this should be super super intuitive like it should never be hard to find"). Opened by "Add photos" on your own post,
 * by Edit's photos, by "Add a photo to…" and by its alert. The New post page's own steps: the photos side by side (each
 * cropped, put first, moved along or taken out, more added) or one clip in the editor, then Save. Save puts them on the
 * same post, so its likes, comments and date stay (the store's setPostMedia, which sends them first, on the strip).
 *
 * Only for your own post. A session that logged itself goes to its composer instead, where posting it adds the photo.
 * Picked before the page opened (the tap on the post opens the picker itself, as a browser needs): handed over in memory.
 * Opened with nothing picked and no photos yet (the alert): on a phone the picker opens by itself as the page arrives.
 */
export default function PostPhotos() {
  const styles = useThemedStyles(styleDefinitions);
  const insets = useSafeAreaInsets();
  const { id = '', picked } = useLocalSearchParams<{ id?: string; picked?: string }>();
  const { posts, currentUserId, sessions, detectedActivities, ready, actions } = useApp();
  const post = posts.find((p) => p.id === id);
  const mine = !!post && post.authorId === currentUserId;

  const [shots, setShots] = useState<PickedMedia[]>([]);
  const shotsNow = useRef(shots);
  shotsNow.current = shots;
  const [clip, setClip] = useState<PickedMedia | null>(null);
  const [cropAt, setCropAt] = useState<number | null>(null);
  const [setUp, setSetUp] = useState(false);
  const [adding, setAdding] = useState(false);
  // What the post had as the page opened: Save with the same again changes nothing.
  const start = useRef<string[]>([]);
  const had = useRef(false);
  // The carousel's videos filmed sideways, told by their stills: one left on its own is shown wide.
  const sideways = useRef(new Set<string>());

  // Not here yet (the alert opened the app): asked for once; until the answer, a spinner.
  const [looked, setLooked] = useState<'gone' | 'failed' | null>(id ? null : 'gone');
  useEffect(() => {
    if (!ready || post || looked || !id) return undefined;
    let on = true;
    void actions.loadPost(id).then(() => 'gone' as const, () => 'failed' as const).then((got) => { if (on) setLooked(got); });
    return () => { on = false; };
  }, [ready, post, looked, id, actions]);

  // Once: a quick second tap on Save would save twice, or land on the page under this one and close that too.
  const left = useRef(false);
  const leave = () => { if (left.current) return; left.current = true; goBack(); catchSecondTap(); };
  // Photos added, taken off, moved or cropped, and not saved: Back asks first, whichever way it is taken (AskBeforeLeaving).
  const changed = setUp && (shots.length !== start.current.length || shots.some((s, i) => (s.uri ?? '') !== start.current[i]));
  const back = () => { if (changed && !left.current) goBack(); else leave(); };
  const asks = changed ? <AskBeforeLeaving saved={left} /> : null;

  /** What was picked, onto the photos there are: one video alone is a clip; several things are their photos. */
  const take = (list: PickedMedia[], base: PickedMedia[]) => {
    if (list.length === 1 && list[0].kind === 'video') {
      if (base.length) {
        showToast({ title: 'A clip goes on its own', body: 'Take this post’s photos off first to put a clip on it.', icon: 'videocam-outline' });
        return;
      }
      setClip(list[0]);
      return;
    }
    const photos = list.filter((m) => m.kind === 'photo' && !!m.uri);
    if (photos.length < list.length) showToast({ title: 'Videos left out', body: 'Several at once are photos only, so just the photos were kept.', icon: 'images-outline' });
    const all = [...base, ...photos];
    if (all.length > CAROUSEL_MAX) showToast({ title: `${CAROUSEL_MAX} photos at most`, body: `A post holds up to ${CAROUSEL_MAX}. The first ${CAROUSEL_MAX} were kept.`, icon: 'images-outline' });
    setShots(all.slice(0, CAROUSEL_MAX));
  };

  // Once, as the post is here: its photos, then what was picked.
  useEffect(() => {
    if (setUp || !post || !mine) return;
    if (post.autoLogged) {
      const to = autoPostPhotoPage(post, sessions, detectedActivities);
      if (to) router.replace(to); else leave();
      return;
    }
    setSetUp(true);
    had.current = hasMedia(post);
    // Each page as it is on the post: a carousel's video stays a video, shown by its still, and all keep the post's shape.
    const existing: PickedMedia[] = post.videoUrl ? [] : slidesOf(post).map(({ picture, video }) => ({ uri: video ?? picture, label: video ? 'Video' : 'Photo', kind: video ? 'video' as const : 'photo' as const, thumbnailUrl: picture, orientation: post.orientation }));
    for (const m of existing) if (m.kind === 'video' && m.uri && m.thumbnailUrl) { const video = m.uri; Image.getSize(m.thumbnailUrl, (w, h) => { if (w > h) sideways.current.add(video); }, () => undefined); }
    start.current = existing.map((m) => m.uri ?? '');
    const handed = picked === '1' ? takePicked(post.id) : null;
    if (handed?.length) take(handed, existing);
    else setShots(existing);
  }, [setUp, post, mine]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Where from, then the picker (from the tap itself: a browser opens its file box only then). */
  const openPicker = () => {
    if (adding) return;
    askMediaSource('all', (source: MediaSource) => {
      if (source === 'trim') return;
      const hold = Platform.OS === 'web' ? null : setTimeout(() => setAdding(true), 600);
      fromSourceMany(source, 'all', CAROUSEL_MAX, true)
        .then((list) => { if (list?.length) take(list, shotsNow.current); })
        .catch((err) => showToast({ title: 'Couldn’t add photos', body: err instanceof Error ? err.message : String(err), icon: 'alert' }))
        .finally(() => { if (hold) clearTimeout(hold); setAdding(false); });
    });
  };
  // The row's +: straight to your photos, for as many as are left of the ten (as the New post page's +).
  const addMore = () => {
    const room = CAROUSEL_MAX - shotsNow.current.length;
    if (room <= 0 || adding) return;
    const hold = Platform.OS === 'web' ? null : setTimeout(() => setAdding(true), 600);
    pickPostMedia(room, { photosOnly: true })
      .then((list) => { if (list?.length) take(list, shotsNow.current); })
      .catch((err) => showToast({ title: 'Couldn’t add photos', body: err instanceof Error ? err.message : String(err), icon: 'alert' }))
      .finally(() => { if (hold) clearTimeout(hold); setAdding(false); });
  };

  // Opened with nothing yet (the alert, on a phone): the picker opens by itself once the page is up.
  const asked = useRef(false);
  const empty = setUp && !shots.length && !clip && cropAt === null;
  useEffect(() => {
    if (!empty || had.current || asked.current || Platform.OS === 'web') return undefined;
    asked.current = true;
    const t = setTimeout(openPicker, 450);
    return () => clearTimeout(t);
  }, [empty]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (change: PostMediaChange) => {
    if (!post || left.current) return;
    void actions.setPostMedia(post.id, change);
    leave();
  };
  const savePhotos = () => {
    const now = shots.map((s) => s.uri ?? '');
    // The same photos in the same order: nothing to change.
    if (now.length === start.current.length && now.every((u, i) => u === start.current[i]) && !(had.current && !now.length && post?.videoUrl)) { leave(); return; }
    if (!now.length) {
      if (post && !hasMoreThanMedia(post)) { sayNeedsWords(); return; }
      confirm({ title: post?.videoUrl ? 'Take the clip off?' : post?.slideVideos ? 'Take the photos and videos off?' : 'Take the photos off?', message: 'Your post stays, with its likes and comments.', confirmLabel: 'Take off', destructive: true, onConfirm: () => save({ kind: 'photos', photos: [] }) });
      return;
    }
    const alone = shots.length === 1;
    save({ kind: 'photos', photos: shots.map((s) => (s.kind === 'video'
      ? { uri: s.thumbnailUrl ?? '', video: s.uri, orientation: alone && s.uri && sideways.current.has(s.uri) ? 'landscape' as const : s.orientation }
      : { uri: s.uri ?? '', orientation: s.orientation })) });
  };

  // The photos and the editor are black up under the phone's clock: its icons turn light while they are up, as on the New
  // post page (they stood dark on black).
  const blackUp = !!post && mine && (!post.autoLogged || setUp) && (!!clip || shots.length > 0);
  useEffect(() => (blackUp ? holdLightStatusBar() : undefined), [blackUp]);

  if (!post || !mine || (post.autoLogged && !setUp)) {
    return (
      <Screen title="Photos" compactTitle onBack={leave}>
        {post && !mine ? <EmptyState icon="lock-closed-outline" title="Only the person who posted this can change it" action={{ label: 'See the post', onPress: () => router.replace(`/post/${post.id}`) }} />
          : looked === 'failed' && !post ? <EmptyState icon="cloud-offline-outline" title="Couldn’t load this post" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => setLooked(null) }} />
          : looked && !post ? <EmptyState icon="lock-closed-outline" title="This post isn’t available" body="It may have been deleted." action={wayOn.browseFeed} />
          : <View style={styles.wait}><CourtSpinner size={28} /></View>}
      </Screen>
    );
  }

  // A clip: the editor (trim, sound, speed, crop, cover), and Save.
  if (clip) {
    return (
      <View style={styles.deck}>
        <MediaEditor
          media={clip}
          portraitRatio={POST_RATIO}
          doneLabel="Save"
          onBack={() => { setClip(null); if (!shotsNow.current.length && !had.current) leave(); }}
          onDone={(r) => save({ kind: 'clip', uri: r.media.uri ?? '', cover: r.media.thumbnailUrl, orientation: r.orientation, label: r.media.label, trimStart: r.trimStart, trimEnd: r.trimEnd, muted: r.muted, volume: r.volume, speed: r.speed, crop: r.crop, firstFrameAt: firstFrameAt(r.media, r.trimStart) })}
        />
      </View>
    );
  }

  // One photo in the editor, back to the row after.
  const cropping = cropAt !== null ? shots[cropAt] : null;
  if (cropping && cropAt !== null) {
    return (
      <View style={styles.deck}>
        {asks}
        <MediaEditor
          key={cropping.uri}
          media={cropping}
          portraitRatio={POST_RATIO}
          doneLabel="Done"
          onBack={() => setCropAt(null)}
          onDone={(r) => { setShots((was) => was.map((m, k) => (k === cropAt ? r.media : m))); setCropAt(null); }}
        />
      </View>
    );
  }

  const title = had.current ? 'Edit photos' : 'Add photos';
  if (shots.length) {
    return (
      <>
      {asks}
      <PhotosStep
        photos={shots}
        max={CAROUSEL_MAX}
        adding={adding}
        title={title}
        nextLabel="Save"
        onBack={back}
        onNext={savePhotos}
        onCrop={(i) => setCropAt(i)}
        canCrop={(i) => shots[i]?.kind === 'photo' && isLocalMedia(shots[i]?.uri)}
        onRemove={(i) => setShots((was) => was.filter((_, k) => k !== i))}
        onCover={(i) => setShots((was) => [was[i], ...was.filter((_, k) => k !== i)])}
        onMove={(from, to) => setShots((was) => {
          if (to < 0 || to >= was.length) return was;
          const next = [...was];
          [next[from], next[to]] = [next[to], next[from]];
          return next;
        })}
        onAdd={addMore}
        addsPhotosOnly
      />
      </>
    );
  }

  // Nothing on it (yet, or any more): the photo's own place, as on the New post page, and Save once one was taken off.
  return (
    <View style={[styles.deck, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {asks}
      <View style={styles.bar}>
        <Press accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={back} style={styles.barSide}>
          <Ionicons name="chevron-back" size={26} color={colors.onMedia} />
        </Press>
        <Text style={styles.barTitle} maxFontSizeMultiplier={TextScale.CARD}>{title}</Text>
        <View style={[styles.barSide, styles.barRight]}>
          {had.current ? (
            <Press accessibilityRole="button" accessibilityLabel="Save" hitSlop={8} onPress={savePhotos} style={styles.save}>
              <Text style={styles.saveText} maxFontSizeMultiplier={TextScale.CARD}>Save</Text>
            </Press>
          ) : null}
        </View>
      </View>
      <View style={styles.stage}>
        <View style={styles.place}>
          <PhotoPlace onPhoto={openPicker} onClip={openPicker} busy={adding ? 'all' : null} done={false} />
        </View>
        <Text style={styles.hint} maxFontSizeMultiplier={TextScale.CARD}>It goes on this post. Its likes and comments stay.</Text>
      </View>
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  // The photo editor's own dark deck, as the New post page's steps.
  deck: { flex: 1, backgroundColor: '#000' },
  wait: { paddingVertical: 60, alignItems: 'center' },
  bar: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  barSide: { minWidth: 72 },
  barRight: { alignItems: 'flex-end' },
  barTitle: { ...typography.smallStrong, color: colors.onMedia },
  save: { paddingHorizontal: spacing.lg, paddingVertical: 8, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.brand },
  saveText: { ...typography.smallStrong, color: colors.brandInk },
  stage: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.lg },
  place: { width: '84%', maxWidth: 440, aspectRatio: POST_RATIO, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  hint: { ...typography.small, color: colors.onMedia, opacity: 0.7, textAlign: 'center', marginTop: spacing.lg },
});
