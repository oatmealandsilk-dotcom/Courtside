import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClipVideo } from '@/components/ClipVideo';
import type { GroupHours, Post } from '@/data/types';
import { useSoundMuted } from '@/features/feed/sound';
import { shownName } from '@/features/people/shownName';
import { thenWords } from '@/features/practiceGroup/GroupNumber';
import { along, hoursSpoken, hoursWords, shortDay, sum } from '@/features/practiceGroup/hours';
import { pictureOf, useMemories } from '@/features/practiceGroup/useMemories';
import { useGroupHours, usePracticeGroup } from '@/features/practiceGroup/usePracticeGroup';
import { cropLayer, cropped, inWideBox, POST_SHAPE, WIDE_SHAPE, wideBoxIn } from '@/lib/crop';
import { inWords } from '@/lib/format';
import { goBack } from '@/lib/goBack';
import { useLightStatusWhileFocused } from '@/lib/statusBarStyle';
import { useApp } from '@/store/AppContext';
import { spacing, typography } from '@/theme';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';

const LONG_DAY: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' };

/**
 * One of a practice group's memories, whole screen (Dec 27, owner: "pics and videos like memories"): the photo or the
 * clip, who posted it and when, and where the group's number stood by then. Swipe for the next. Only what is in the
 * group's feed (useMemories); likes and comments are on the post itself, one tap away.
 */
export default function GroupMemory() {
  const { group: groupId = '', id } = useLocalSearchParams<{ group?: string; id?: string }>();
  // The page's own size: on a computer the menu beside it takes some of the window.
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const insets = useSafeAreaInsets();
  // Its hours are only read once your practice group is known: asked here too, for this page opened by its address.
  usePracticeGroup();
  const read = useGroupHours();
  const hours = read && read !== 'off' && read.groupId === groupId ? read : null;
  const { memories, ready } = useMemories(groupId);
  const list = useRef<FlatList<Post>>(null);
  const [open, setOpen] = useState(id);
  const at = Math.max(0, memories.findIndex((p) => p.id === open));
  const [muted, setMuted] = useSoundMuted();
  useLightStatusWhileFocused();
  const close = () => goBack('/practice-group');
  // Opened cold on one that has gone (taken down, or its author left): back to the group.
  const gone = ready && !memories.length;
  useEffect(() => { if (gone) close(); }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps
  const to = (i: number) => { const p = memories[i]; if (!p) return; setOpen(p.id); list.current?.scrollToIndex({ index: i, animated: true }); };
  const post = memories[at];
  const wide = width >= 700;
  return (
    <View style={styles.page} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; setSize({ width: w, height: h }); }}>
      {post && width ? (
        <FlatList
          ref={list}
          data={memories}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(p) => p.id}
          // A phone turned, or a window resized: laid out again on the one that is open.
          key={width}
          initialScrollIndex={at}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          windowSize={3}
          initialNumToRender={1}
          extraData={`${post.id}${muted}${hours ? sum(hours.weeks) : ''}`}
          onMomentumScrollEnd={(e) => { const p = memories[Math.round(e.nativeEvent.contentOffset.x / width)]; if (p) setOpen(p.id); }}
          scrollEventThrottle={32}
          onScroll={(e) => { const x = e.nativeEvent.contentOffset.x / width; const p = memories[Math.round(x)]; if (p && Math.abs(x - Math.round(x)) < 0.02) setOpen(p.id); }}
          renderItem={({ item }) => <Memory post={item} hours={hours} active={item.id === post.id} muted={muted} width={width} height={height} bottom={insets.bottom} />}
        />
      ) : null}
      <View style={[styles.bar, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
        <Round icon="close" label="Close" onPress={close} />
        {post?.videoUrl ? <Round icon={muted ? 'volume-mute' : 'volume-high'} label={muted ? 'Turn sound on' : 'Turn sound off'} onPress={() => setMuted(!muted)} /> : null}
      </View>
      {wide && at > 0 ? <View style={[styles.side, { left: spacing.lg }]}><Round icon="chevron-back" label="Newer" onPress={() => to(at - 1)} /></View> : null}
      {wide && at < memories.length - 1 ? <View style={[styles.side, { right: spacing.lg }]}><Round icon="chevron-forward" label="Older" onPress={() => to(at + 1)} /></View> : null}
    </View>
  );
}

function Round({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={({ pressed }) => [styles.round, pressed && styles.dim]}>
      <Ionicons name={icon} size={22} color="#FFFFFF" />
    </Pressable>
  );
}

function Memory({ post, hours, active, muted, width, height, bottom }: { post: Post; hours: GroupHours | null; active: boolean; muted: boolean; width: number; height: number; bottom: number }) {
  const { users, currentUser } = useApp();
  const author = post.authorId === currentUser?.id ? currentUser : users.find((u) => u.id === post.authorId);
  const then = hours ? thenWords(hours, post.createdAt) : null;
  const day = inWords(new Date(post.createdAt), LONG_DAY);
  const name = author ? shownName(author) : 'A member';
  // Where it is between the first day and today.
  const spot = hours && then ? Math.min(1, Math.max(0, along(hours, Date.parse(post.createdAt)) / Math.max(0.001, along(hours, Date.now())))) : 0;
  // A clip cut in the editor is drawn as on its own page (lib/crop), standing still and playing (sweep Dec 29: all of it was
  // on show here). Where this page shows a clip whole with black around, a landscape one or any on a computer, a cut one
  // keeps to the frame it was cut in. An upright clip given the wide frame counts as cut: its cover says which it is.
  const [upright, setUpright] = useState(false);
  const landscape = post.orientation === 'landscape';
  const whole = landscape || width >= 700;
  const clip = post.kind === 'clip' || !!post.videoUrl;
  const frame = !clip || !whole ? 0 : landscape ? (inWideBox(upright ? 0.5 : 0, post.crop) ? WIDE_SHAPE : 0) : cropped(post.crop) ? post.crop?.frame || POST_SHAPE : 0;
  const fit = whole && !frame ? 'contain' : 'cover';
  return (
    <View style={[styles.sheet, { width, height }]}>
      <View style={frame ? wideBoxIn({ w: width, h: height }, frame) : StyleSheet.absoluteFill}>
        <View style={cropLayer(post.crop, frame || width / Math.max(1, height))}>
          <ExpoImage source={{ uri: pictureOf(post) }} contentFit={fit} style={StyleSheet.absoluteFill} accessibilityLabel={`${name}, ${day}`} onLoad={clip && landscape ? (e) => { if (e.source.height > e.source.width) setUpright(true); } : undefined} />
          {post.videoUrl && active ? (
            <View style={StyleSheet.absoluteFill}>
              <ClipVideo uri={post.videoUrl} poster={pictureOf(post)} active muted={muted || !!post.muted} fit={fit} trimStart={post.trimStart} trimEnd={post.trimEnd} speed={post.speed} volume={post.volume} />
            </View>
          ) : null}
        </View>
      </View>
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.45)', 'transparent', 'transparent', 'rgba(0,0,0,0.78)']} locations={[0, 0.2, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <View style={styles.footHold} pointerEvents="box-none">
      <View style={[styles.foot, { paddingBottom: bottom + spacing.xl }]} pointerEvents="box-none">
        {then ? (
          <View accessible accessibilityLabel={`${hoursSpoken(then.minutes)} ${then.words}`}>
            <Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.number}>
              {then.h ? <>{then.h}<Text style={styles.unit}>h </Text></> : null}{then.m || !then.h ? <>{then.m}<Text style={styles.unit}>m</Text></> : null}
            </Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.words}>{then.words}</Text>
          </View>
        ) : null}
        <View style={styles.who}>
          <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.words, styles.fill]}>{name}, {day}</Text>
          <Pressable accessibilityRole="link" accessibilityLabel="Open the post" hitSlop={12} onPress={() => router.push(`/post/${post.id}`)} style={({ pressed }) => pressed && styles.dim}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.link}>Open post</Text>
          </Pressable>
        </View>
        {hours && then ? (
          <View accessible={false} importantForAccessibility="no-hide-descendants">
            <View style={styles.track}><View style={[styles.gone, { width: `${spot * 100}%` }]} /><View style={[styles.dot, { left: `${spot * 100}%` }]} /></View>
            <View style={styles.ends}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{shortDay(hours.start)}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{hoursWords(sum(hours.weeks))} today</Text>
            </View>
          </View>
        ) : null}
      </View>
      </View>
    </View>
  );
}

// Always over a picture: white on dark in every theme, as the clips' pages are.
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#000' },
  // (A cut clip is laid out bigger than its page.)
  sheet: { overflow: 'hidden' },
  bar: { position: 'absolute', left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  side: { position: 'absolute', top: '46%' },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  footHold: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  foot: { paddingHorizontal: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 640 },
  number: { ...typography.display, fontSize: 60, lineHeight: 66, letterSpacing: -2.5, fontWeight: '300', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  unit: { fontSize: 24, letterSpacing: -0.4 },
  words: { ...typography.body, lineHeight: 21, color: '#FFFFFF' },
  link: { ...typography.bodyStrong, color: '#FFFFFF' },
  who: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  fill: { flex: 1 },
  track: { height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.28)', marginHorizontal: 5 },
  gone: { height: 2, borderRadius: 1, backgroundColor: '#FFFFFF' },
  dot: { position: 'absolute', top: -4, width: 10, height: 10, marginLeft: -5, borderRadius: 5, backgroundColor: '#FFFFFF' },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm },
  small: { ...typography.small, color: 'rgba(255,255,255,0.78)' },
  dim: { opacity: PRESS_DIM },
});
