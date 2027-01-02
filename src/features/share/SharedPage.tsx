import { THREE_ON } from '@/features/three/three';
import { useBarInset } from '@/features/navigation/barInset';
import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import Animated, { FadeIn } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { BrandMark } from '@/components/BrandMark';
import { CourtSpinner } from '@/components/CourtSpinner';
import { HitGlyph } from '@/components/HitGlyph';
import { MediaPlaceholder } from '@/components/MediaPlaceholder';
import { SessionStrip } from '@/components/session/SessionStrip';
import { TileCover } from '@/components/TileCover';
import { CourtGlyph } from '@/components/map/CourtGlyph';
import { Avatar, Button } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { fetchSharePreview, fetchShareReferrer } from '@/data/api';
import type { ShareKind, SharePerson, SharePreview, ShareTile } from '@/data/types';
import { hitWhenHere } from '@/features/hits/courtClock';
import { headSource } from '@/features/activity/format';
import { FORMAT_LABEL, levelText } from '@/features/hits/format';
import { rememberReferrer, rememberShareTarget } from '@/features/invite/referral';
import { InvitedOnIphone } from '@/features/invite/InvitedOnIphone';
import { isAppleMobileBrowser } from '@/lib/browserDevice';
import { groupCodeIn } from '@/lib/shareLink';
import { useGateSpace } from '@/lib/useGateSpace';
import { colors, font, lift, radius, spacing, typography, wordmarkFont } from '@/theme';
import { isOfficial } from '@/features/players/official';
import { OfficialCheck } from '@/components/OfficialCheck';
import { markWords } from '@/components/RatingMarkWords';
import { NOT_VERIFIED, verifiedMark } from '@/features/players/ratingProof';
import { InkButton, PlainActions, PlainPage, PlainWords, TextAction } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { newPostLookOn } from '@/features/posts/newPostLook';
import { cardCropLayer, tileCropLayer } from '@/lib/crop';
import { duration } from '@/lib/format';
import { useHoldWebLoader } from '@/lib/webLoader';
import { shownName } from '@/features/people/shownName';
import { corner } from '@/theme/look';

/** No boxes (features/noBoxes, #13): the locked note as plain words, the join as words and one ink button. */
const PLAIN = noBoxes(13);

/**
 * What a link shared outside the app shows someone with no account: the
 * thing itself, read-only (only what a stranger may see: share_preview,
 * migration 68), and one strong way in. Whatever they tap is remembered
 * (rememberShareTarget) through sign-up and setup, and the app opens on that
 * same thing afterwards; tapping "I'm in" on an open hit joins it too. The
 * sharer's handle on the link (?ref=) is kept, so the join counts as theirs.
 *
 * A private account, a teen, or anything taken down shows one calm card,
 * "Join CourtSide to see this", which says nothing about whose it was.
 */
export function SharedPage({ kind, id }: { kind: ShareKind; id: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const space = useGateSpace();
  // A visitor's page keeps the tab bar on a phone: the last buttons scroll clear of it.
  const barInset = useBarInset();
  const params = useLocalSearchParams<{ ref?: string; gc?: string; name?: string; lat?: string; lng?: string }>();
  const [preview, setPreview] = useState<SharePreview | null | undefined>(undefined);

  // The "shared this with you" line only names someone the server vouches for.
  // The page holds its spinner until that answer is in too, then the line
  // fades in above the card instead of popping in and pushing it down.
  const [sharer, setSharer] = useState<SharePerson | null>(null);
  const [refDone, setRefDone] = useState(!params.ref);
  useEffect(() => {
    if (!params.ref) { setRefDone(true); return; }
    let live = true;
    setRefDone(false);
    void rememberReferrer(String(params.ref));
    fetchShareReferrer(String(params.ref))
      .then((who) => { if (live) setSharer(who); })
      .catch(() => undefined)
      .finally(() => { if (live) setRefDone(true); });
    return () => { live = false; };
  }, [params.ref]);
  useEffect(() => {
    let live = true;
    setPreview(undefined);
    fetchSharePreview(kind, id).then((got) => { if (live) setPreview(got); }).catch(() => { if (live) setPreview(null); });
    return () => { live = false; };
  }, [kind, id]);

  // The page inside the app this link is about: where they land once they are in.
  const courtName = String(params.name ?? '').trim() || preview?.court?.name || 'This court';
  const inside = kind === 'post' ? `/post/${id}`
    : kind === 'profile' ? `/user/${id}`
    : kind === 'hit-request' ? `/hit-request/${id}`
    : kind === 'question' ? `/question/${id}`
    : kind === 'group' ? `/g/${id}`
    : `/court/${id}?name=${encodeURIComponent(courtName)}&lat=${encodeURIComponent(String(params.lat ?? ''))}&lng=${encodeURIComponent(String(params.lng ?? ''))}`;

  const waiting = preview === undefined || !refDone;
  // The website's loader stays up until this is in (webLoader.web.ts).
  useHoldWebLoader(waiting);
  const open = !!preview?.open;
  const author = preview?.author;
  const city = cityOf(author?.location);
  const hitOpen = open && kind === 'hit-request' && !preview?.gone && !preview?.hit?.groupOnly && (preview?.hit?.spotsLeft ?? 0) > 0;
  const cta = !open ? (kind === 'group' && sharer ? 'Take my spot' : 'Join CourtSide')
    : kind === 'hit-request' ? (hitOpen ? "I’m in" : 'Find a hit near you')
    : kind === 'profile' ? `Play with @${author?.handle ?? 'them'}`
    : kind === 'question' ? 'Join the conversation'
    : kind === 'court' ? 'See who plays here'
    : city ? `See more from ${city} players` : 'See more on CourtSide';
  const pitch = !open ? 'Players near you are already on it. Free to join.'
    : kind === 'hit-request' && hitOpen ? `Make an account and you’re in. ${first(author)} sees it straight away.`
    : kind === 'profile' ? `Hit with ${first(author)}, find courts and open hits near you.`
    : 'Find players, courts and open hits near you. Free to join.';

  const go = async (create: boolean) => {
    await rememberShareTarget(inside, hitOpen && create ? id : undefined);
    router.push({ pathname: '/sign-in', params: { mode: create ? 'create' : 'sign-in' } });
  };

  // A friend's group link on an iPhone (Dec 31): the iPhone app, with the code that brings them into the group from there.
  const code = kind === 'group' && isAppleMobileBrowser() ? groupCodeIn(params.gc) : null;
  if (code && !waiting) return <InvitedOnIphone handle="" group={{ code, by: sharer ? first(sharer) : undefined }} onWebsite={() => { void go(true); }} />;

  // No boxes: a locked page states one thing, so it is placed as one (PlainPage) rather than stacked under the bar.
  const lockedPage = PLAIN && !waiting && (!open || !preview);
  return (
    <View style={styles.page}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: space.top, paddingBottom: spacing.xxxl + barInset }]}>
        <View style={[styles.column, lockedPage && styles.plainColumn]}>
          <View style={styles.bar}>
            <View style={styles.brand}>
              <BrandMark size={26} />
              <Text style={styles.wordmark}>CourtSide</Text>
            </View>
            <Press accessibilityRole="button" hitSlop={10} onPress={() => { void go(false); }}>
              <Text style={styles.signIn}>Log in</Text>
            </Press>
          </View>

          {/* No boxes: a locked page says who shared it inside its own group of words (below). */}
          {sharer && !waiting && !lockedPage ? (
            <Animated.View entering={FadeIn.duration(240)} style={styles.invited}>
              <Ionicons name="paper-plane-outline" size={13} color={colors.brand} />
              <Text style={styles.invitedText} numberOfLines={1}>{shownName(sharer)} shared this with you</Text>
            </Animated.View>
          ) : null}

          {lockedPage ? (
            <PlainPage>
              {kind === 'group' && sharer ? (
                // A friend's group link is their invite (features/three): their face, and the spot it holds.
                <>
                  <Avatar uri={sharer.avatarUrl} name={sharer.name} seed={sharer.id} size={72} style={styles.inviteFace} />
                  <PlainWords size="xl" title={`${first(sharer)} saved you a spot`} body={THREE_ON ? `${first(sharer)}’s link gets you straight in, and to their hitting group.` : `Join CourtSide from ${first(sharer)}’s link to get into their hitting group.`} />
                </>
              ) : (
                <>
                  {sharer ? <Text style={styles.plainBy} numberOfLines={1}>{shownName(sharer)} shared this with you</Text> : null}
                  <Locked group={kind === 'group'} />
                </>
              )}
              <PlainActions align="start" style={styles.plainPageActions}>
                <InkButton label={cta} onPress={() => { void go(true); }} />
                {/* The invite says one thing; Log in is in its top bar. */}
                {kind === 'group' && sharer ? null : <TextAction label="Log in" onPress={() => { void go(false); }} />}
              </PlainActions>
            </PlainPage>
          ) : waiting ? (
            <View style={styles.loading}><CourtSpinner size={32} /></View>
          ) : !open || !preview ? (
            <Locked group={kind === 'group'} />
          ) : kind === 'post' && preview.post ? (
            <PostCard preview={preview} />
          ) : kind === 'hit-request' && preview.hit ? (
            <HitCardPublic preview={preview} />
          ) : kind === 'profile' && preview.profile ? (
            <ProfileCard preview={preview} />
          ) : kind === 'question' && preview.question ? (
            <QuestionCard preview={preview} />
          ) : kind === 'court' && preview.court ? (
            <CourtCard name={courtName} preview={preview} />
          ) : <Locked />}

          {waiting || lockedPage ? null : PLAIN ? (
            // A page, so the way in sits at the left under the words, the button first. No rule above it, and a
            // locked page leaves out the pitch: its own two lines already say it (and "players near you" is not true in every town).
            <View style={styles.plainJoin}>
              {open && preview ? <Text style={styles.plainPitch}>{pitch}</Text> : null}
              <PlainActions align="start" style={styles.plainActions}>
                <InkButton label={cta} onPress={() => { void go(true); }} />
                <TextAction label="Log in" onPress={() => { void go(false); }} />
              </PlainActions>
            </View>
          ) : (
            <View style={styles.join}>
              <Text style={styles.pitch}>{pitch}</Text>
              <Button label={cta} full onPress={() => { void go(true); }} />
              <Press accessibilityRole="button" hitSlop={8} onPress={() => { void go(false); }} style={styles.already}>
                <Text style={styles.alreadyText}>Already on CourtSide? <Text style={styles.alreadyLink}>Log in</Text></Text>
              </Press>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** "Raleigh" from "Raleigh, NC". */
const cityOf = (location?: string) => location?.split(',')[0]?.trim() || '';
const first = (p?: SharePerson) => p?.name.trim().split(/\s+/)[0] || 'They';
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Person({ person, line }: { person: SharePerson; line?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  // Their real name is the only name (Dec 15: the @handle is on their profile); under it, what they did, or their town.
  const under = line || person.location || '';
  return (
    <View style={styles.person}>
      {/* Their picture opens their profile, signed out its public look (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
      <FaceLink userId={person.id} name={person.name}><Avatar uri={person.avatarUrl} name={person.name} seed={person.id} size={40} ring={person.isCoach} /></FaceLink>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.personName} numberOfLines={1}>{shownName(person)}</Text>
        {under ? <Text style={styles.personLine} numberOfLines={1}>{under}</Text> : null}
      </View>
    </View>
  );
}

function Locked({ group = false }: { group?: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  if (PLAIN) {
    // Today's words, as a page's headline and its line.
    return (
      <PlainWords size="xl" title={group ? 'Join CourtSide to see this group' : 'Join CourtSide to see this'} body="It’s shared with players on CourtSide. Make a free account and it opens right here." />
    );
  }
  return (
    <View style={[styles.card, styles.lockedCard]}>
      <View style={styles.lockedIcon}><Ionicons name="lock-closed-outline" size={24} color={colors.brand} /></View>
      <Text style={styles.lockedTitle}>{group ? 'Join CourtSide to see this group' : 'Join CourtSide to see this'}</Text>
      <Text style={styles.lockedBody}>It’s shared with players on CourtSide. Make a free account and it opens right here.</Text>
    </View>
  );
}

function PostCard({ preview }: { preview: SharePreview }) {
  const styles = useThemedStyles(styleDefinitions);
  const post = preview.post!;
  const picture = post.thumbnailUrl || post.imageUrl;
  const moving = !!post.videoUrl || post.kind === 'clip';
  const where = post.courtName || post.location;
  // The session in the app's own session box (Oct 5, owner: one look): what it was and how long, all a link is given.
  const session = post.session?.minutes ? { focus: post.session.focus ?? '', minutes: post.session.minutes, drills: [], kind: post.session.kind,
    // A Garmin's says so, with its model, as in the app (headSource, migration 308): Garmin's brand rules.
    ...(post.session.source === 'garmin' ? { activityId: post.id, source: 'garmin' as const, model: post.session.model } : {}) } : null;
  // Since Dec 1 (features/posts/newPostLook): the gallery card's plain look, no box and no stats card: who, the picture
  // square cornered at 4:5, what it was and how long as one line, the words, the counts.
  if (newPostLookOn) {
    const what = session ? [session.kind === 'match' ? 'Match' : session.kind === 'fitness' ? 'Workout' : session.kind === 'drills' ? 'Drills' : session.focus && session.focus !== 'On court' ? session.focus : 'Practice', duration(session.minutes)].join(' · ') : null;
    return (
      <View style={styles.plainPost}>
        {preview.author ? <Person person={preview.author} line={where ? `at ${where}` : undefined} /> : null}
        {picture ? (
          <View style={[styles.plainMedia, { aspectRatio: post.orientation === 'landscape' ? 16 / 9 : 4 / 5 }]}>
            <ExpoImage source={{ uri: picture }} style={cardCropLayer(post)} contentFit="cover" accessibilityLabel={moving ? 'The clip' : 'The photo'} />
            {moving ? <View style={styles.plainPlay}><Ionicons name="play" size={22} color={colors.onMedia} /></View> : null}
          </View>
        ) : post.mediaLabel || moving ? (
          // (A clip with no cover saved: the court card its card in the app shows, never no sign of it.)
          <View style={styles.plainMedia}><MediaPlaceholder label={post.mediaLabel ?? 'Clip'} seed={post.id} /></View>
        ) : null}
        {what ? <Text style={styles.plainWhat}>{what}</Text> : null}
        {session && headSource(session) ? <Text style={styles.metaText}>{headSource(session)}</Text> : null}
        {post.body ? <Text style={styles.body}>{post.body}</Text> : null}
        <Text style={styles.metaText}>{count(post.likes, 'like')} · {count(post.comments, 'comment')}</Text>
      </View>
    );
  }
  return (
    <View style={styles.card}>
      {preview.author ? <Person person={preview.author} line={where ? `at ${where}` : undefined} /> : null}
      {picture ? (
        <View style={[styles.media, { aspectRatio: post.orientation === 'landscape' ? 16 / 9 : 4 / 5 }]}>
          <ExpoImage source={{ uri: picture }} style={cardCropLayer(post)} contentFit="cover" accessibilityLabel={moving ? 'The clip' : 'The photo'} />
          {moving ? <View style={styles.play}><Ionicons name="play" size={26} color={colors.brandInk} /></View> : null}
        </View>
      ) : post.mediaLabel || moving ? (
        <View style={styles.mediaPlain}><MediaPlaceholder label={post.mediaLabel ?? 'Clip'} seed={post.id} /></View>
      ) : null}
      {post.body ? <Text style={styles.body}>{post.body}</Text> : null}
      {session ? <SessionStrip session={session} title={!session.kind && session.focus && session.focus !== 'On court' ? session.focus : undefined} /> : null}
      <View style={styles.meta}>
        <Text style={styles.metaText}>{count(post.likes, 'like')} · {count(post.comments, 'comment')}</Text>
      </View>
    </View>
  );
}

function HitCardPublic({ preview }: { preview: SharePreview }) {
  const styles = useThemedStyles(styleDefinitions);
  const hit = preview.hit!;
  const over = !!preview.gone;
  // The server says "gone" for either; one that hasn't started yet was called off.
  const off = over && Date.parse(hit.startsAt) > Date.now();
  const full = !over && hit.spotsLeft === 0;
  // The level's scale (NTRP, UTR or ITF) is the poster's own, as on the hit
  // in the app: their shared profile says which, the hit's preview doesn't.
  const [scale, setScale] = useState<string | undefined>(undefined);
  const posterId = preview.author?.id;
  useEffect(() => {
    if (!posterId || (hit.levelMin === undefined && hit.levelMax === undefined)) return undefined;
    let live = true;
    fetchSharePreview('profile', posterId).then((got) => { if (live) setScale(got?.profile?.skillSystem); }).catch(() => undefined);
    return () => { live = false; };
  }, [posterId, hit.levelMin, hit.levelMax]);
  return (
    <View style={styles.card}>
      <View style={styles.eyebrowRow}>
        <HitGlyph size={16} color={over ? colors.textFaint : colors.brand} />
        <Text style={[styles.eyebrow, over && { color: colors.textFaint }]}>{off ? 'This hit was called off' : over ? 'This hit is over' : hit.groupOnly ? 'Only their group can join' : full ? (hit.spotsSaved ? (hit.spotsSaved === 1 ? 'Spot saved' : 'Spots saved') : 'This hit is full') : 'Open hit · looking for players'}</Text>
      </View>
      {hit.title ? <Text style={styles.hitWhen}>{hit.title}</Text> : null}
      <Text style={hit.title ? styles.hitWhenUnder : styles.hitWhen}>{hitWhenHere(hit)}</Text>
      <View style={styles.placeRow}>
        <Ionicons name="location-outline" size={16} color={colors.textMuted} />
        <Text style={styles.place} numberOfLines={2}>{hit.place.name}</Text>
      </View>
      <View style={styles.chips}>
        <View style={styles.chip}><Text style={styles.chipText}>{FORMAT_LABEL[hit.format]}</Text></View>
        <View style={styles.chip}><Text style={styles.chipText}>{levelText(hit, scale)}</Text></View>
        {!over && !full && !hit.groupOnly ? <View style={[styles.chip, styles.chipStrong]}><Text style={[styles.chipText, styles.chipStrongText]}>{hit.spotsLeft === 1 ? '1 spot left' : `${hit.spotsLeft} spots left`}</Text></View> : null}
      </View>
      {hit.note ? <Text style={styles.note}>“{hit.note}”</Text> : null}
      {preview.author ? <View style={styles.divider} /> : null}
      {preview.author ? <Person person={preview.author} line="posted this hit" /> : null}
    </View>
  );
}

function Tiles({ tiles }: { tiles: ShareTile[] }) {
  const styles = useThemedStyles(styleDefinitions);
  if (!tiles.length) return null;
  return (
    <View style={styles.tiles}>
      {tiles.slice(0, 6).map((t) => (
        <View key={t.id} style={styles.tile}>
          {t.thumbnailUrl || t.imageUrl
            ? <TileCover uri={t.thumbnailUrl || t.imageUrl} style={tileCropLayer(t, 1)} contentFit="cover" accessibilityLabel={t.body || 'A post'} />
            : <View style={[StyleSheet.absoluteFill, styles.tileText]}><Text style={styles.tileWords} numberOfLines={4}>{t.body || 'A post'}</Text></View>}
        </View>
      ))}
    </View>
  );
}

function ProfileCard({ preview }: { preview: SharePreview }) {
  const styles = useThemedStyles(styleDefinitions);
  const who = preview.author!;
  const p = preview.profile!;
  // A high UTR no admin has approved yet comes as unverifiedRating (migration 250) and shows marked Not verified; an
  // approved one, marked with its whole number ("10 verified").
  const shownRating = p.rating || p.unverifiedRating;
  const mark = !p.rating && p.unverifiedRating ? NOT_VERIFIED : p.rating && p.ratingVerified ? verifiedMark(p.rating) : '';
  return (
    <View style={[styles.card, { alignItems: 'center' }]}>
      <Avatar uri={who.avatarUrl} name={who.name} seed={who.id} size={84} ring={who.isCoach} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm }}><Text style={[styles.profileName, { marginTop: 0 }]}>{who.name}</Text><OfficialCheck userId={who.id} size={18} /></View>
      <Text style={styles.personLine}>@{who.handle}{who.location ? ` · ${who.location}` : ''}</Text>
      {shownRating && !isOfficial(who.id) ? <View style={[styles.chip, styles.chipStrong, { marginTop: spacing.sm }]}><Text style={[styles.chipText, styles.chipStrongText]}>{p.skillSystem ?? 'NTRP'} {shownRating.toFixed(1)}{mark ? <Text style={styles.chipMark}>{'  ·  '}{markWords(mark, 12, colors.textMuted)}</Text> : null}</Text></View> : null}
      {p.bio ? <Text style={[styles.body, { textAlign: 'center' }]}>{p.bio}</Text> : null}
      <View style={styles.stats}>
        <Stat n={p.posts} label={p.posts === 1 ? 'post' : 'posts'} />
        <Stat n={p.followers} label={p.followers === 1 ? 'follower' : 'followers'} />
        <Stat n={p.openHits} label={p.openHits === 1 ? 'open hit' : 'open hits'} />
      </View>
      <View style={{ alignSelf: 'stretch' }}><Tiles tiles={p.recent} /></View>
    </View>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  const styles = useThemedStyles(styleDefinitions);
  return <View style={styles.stat}><Text style={styles.statN}>{n}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

function QuestionCard({ preview }: { preview: SharePreview }) {
  const styles = useThemedStyles(styleDefinitions);
  const q = preview.question!;
  return (
    <View style={styles.card}>
      <View style={styles.eyebrowRow}>
        <Ionicons name="chatbubbles-outline" size={16} color={colors.brand} />
        <Text style={styles.eyebrow}>Community question</Text>
      </View>
      <Text style={styles.title}>{q.title}</Text>
      {q.body ? <Text style={styles.body} numberOfLines={6}>{q.body}</Text> : null}
      <Text style={styles.metaText}>{q.answers ? `${count(q.answers, 'answer')} from players` : 'Be the first to answer'}</Text>
      {preview.author ? <View style={styles.divider} /> : null}
      {preview.author ? <Person person={preview.author} line="asked" /> : null}
    </View>
  );
}

function CourtCard({ name, preview }: { name: string; preview: SharePreview }) {
  const styles = useThemedStyles(styleDefinitions);
  const c = preview.court!;
  const lines = [c.players ? `${count(c.players, 'player')} posting here` : '', c.openHits ? `${count(c.openHits, 'open hit')} coming up` : ''].filter(Boolean);
  return (
    <View style={styles.card}>
      <View style={styles.eyebrowRow}>
        <CourtGlyph size={14} color={colors.brand} />
        <Text style={styles.eyebrow}>Tennis court</Text>
      </View>
      <Text style={styles.title}>{name}</Text>
      <Text style={styles.metaText}>{lines.length ? lines.join(' · ') : 'See who plays here and schedule the first hit.'}</Text>
      <Tiles tiles={c.recent} />
    </View>
  );
}

const styleDefinitions = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.lg },
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: spacing.lg },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wordmark: { fontSize: 20, ...wordmarkFont('700'), color: colors.brand, letterSpacing: -0.6 },
  signIn: { ...typography.bodyStrong, color: colors.brand },
  invited: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.brandDim },
  invitedText: { ...typography.smallStrong, color: colors.brand, flexShrink: 1 },
  loading: { paddingVertical: spacing.xxxl, alignItems: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: spacing.lg, gap: spacing.md, ...lift },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  personName: { ...typography.bodyStrong, color: colors.text },
  personLine: { ...typography.small, color: colors.textMuted },
  media: { width: '100%', borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  mediaPlain: { borderRadius: radius.md, overflow: 'hidden' },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', paddingLeft: 4 },
  body: { ...typography.body, color: colors.text, lineHeight: 22 },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  metaText: { ...typography.small, color: colors.textMuted },
  // A shared post, the gallery card's plain look (newPostLook): no box, the picture square cornered, full width.
  plainPost: { gap: spacing.md },
  plainMedia: { width: '100%', overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  plainPlay: { position: 'absolute', top: spacing.md, right: spacing.md, shadowColor: colors.overlay, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 1 } },
  plainWhat: { ...font('500'), fontSize: 15, lineHeight: 20, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Dec 22 polish: a tag, not a pill: it cannot be pressed, so it takes the hit card's small 6px corner (DESIGN.md, the
  // Pill Rule and the Hit card's room tag) instead of the fully round shape that promises a tap.
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: corner(6), backgroundColor: colors.bgElevated, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  chipText: { ...typography.smallStrong, color: colors.textMuted },
  chipStrong: { backgroundColor: colors.brandDim, borderColor: colors.brandDim },
  chipStrongText: { color: colors.brand },
  chipMark: { ...font('500'), color: colors.textMuted },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // Dec 22 polish: what the card is, as a Small Strong line in its own words, not an all-caps kicker over the heading
  // (DESIGN.md, the No-Kicker Rule).
  eyebrow: { ...typography.smallStrong, color: colors.brand, flexShrink: 1 },
  hitWhen: { ...typography.display, color: colors.text },
  hitWhenUnder: { ...typography.title, fontSize: 20, color: colors.text },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -spacing.xs },
  place: { ...typography.heading, color: colors.text, flexShrink: 1 },
  note: { ...typography.body, color: colors.textMuted, fontStyle: 'italic' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  title: { ...typography.title, color: colors.text },
  profileName: { ...typography.title, color: colors.text, marginTop: spacing.sm },
  stats: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-around', paddingVertical: spacing.sm },
  stat: { alignItems: 'center' },
  statN: { ...typography.heading, color: colors.text },
  statLabel: { ...typography.small, color: colors.textMuted },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  tile: { width: '32%', aspectRatio: 1, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  tileText: { padding: spacing.sm, justifyContent: 'center', backgroundColor: colors.brandDim },
  tileWords: { ...typography.small, color: colors.brand },
  lockedCard: { alignItems: 'center', paddingVertical: spacing.xxl },
  lockedIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brandDim, alignItems: 'center', justifyContent: 'center' },
  lockedTitle: { ...typography.title, color: colors.text, textAlign: 'center' },
  lockedBody: { ...typography.body, color: colors.textMuted, textAlign: 'center', maxWidth: 320 },
  join: { gap: spacing.md, paddingTop: spacing.sm },
  pitch: { ...typography.body, color: colors.textMuted, textAlign: 'center' },
  // A full 44-point target for the finger (it was about 34 with its slop).
  already: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  alreadyText: { ...typography.small, color: colors.textMuted },
  alreadyLink: { ...typography.smallStrong, color: colors.brand },
  // A locked page: the column takes the height under the bar, so PlainPage can place the words in it.
  plainColumn: { flexGrow: 1 },
  // Who shared it: the first line of the locked page's group, small and muted, 8 above the headline.
  plainBy: { ...typography.small, color: colors.textMuted, marginBottom: spacing.sm },
  inviteFace: { alignSelf: 'flex-start', marginBottom: spacing.lg },
  plainPageActions: { marginTop: spacing.xl },
  plainJoin: { paddingTop: spacing.xs },
  plainPitch: { ...typography.body, color: colors.textMuted, marginTop: spacing.lg },
  plainActions: { marginTop: spacing.lg },
});
