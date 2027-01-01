import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Reanimated, { FadeIn, FadeInDown, FadeInLeft, FadeInRight, FadeInUp, FadeOutUp, ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui';
import { SOFT, SOFT_DARK, SoftGround } from '@/components/ui/SoftGround';
import { Submit } from '@/components/sheet/SheetForm';
import type { HeadToHead as Known, User } from '@/data/types';
import { dayWords } from '@/features/activity/format';
import { flipSets, recordLine, scoreText, setsWinner, spokenScore } from '@/features/activity/score';
import { setHalfHere, useHalfPhoto } from '@/features/headToHead/photos';
import { headToHeadOpen, recordAgainst, recordAgainstName, type RecordNow } from '@/features/headToHead/record';
import { CutPhoto, pickFromBank, setMatchPhoto, usePhotoBank, type PickedPhoto } from '@/features/photoBank';
import { afterReport } from '@/features/moderation/reportThanks';
import { MenuSheet, type MenuSheetItem } from '@/components/MenuSheet';
import { afterMenu, confirmReport } from '@/lib/confirm';
import { show as showToast } from '@/lib/toast';
import { startRematch } from '@/features/hits/rematch';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { EASE_OUT } from '@/theme/motion';
import { PRESS_DIM } from '@/theme/press';
import { TextScale } from '@/theme/textScale';
import { font, pageIsDark, spacing, typography } from '@/theme';

/** The number holds at what it was, then turns over to what it is now, with a beat under the finger. */
const TURN_AT = 950;
/** No answer about the record by now: the match's own score stands in its place. */
const WAIT_MS = 5000;

/** Someone on one half: a CourtSide player, or just a name typed in. */
type Person = { key: string; name: string; user?: User };

/**
 * You against them (Jan 1, 2027, Robert, on overlay 98: "a cool screen for head to head ... Everytime you log a match
 * against someone it will show up"): two tall photos side by side, a name on each, and your record between them, turning
 * over to count the match you just logged. Opened by headToHeadAfter (features/headToHead/record) with ?session=, and from
 * the Head to head card on a player's page with ?with=, where its button is Rematch.
 *
 * Doubles has each pair side by side on its own side of the net (Jan 1, Robert), you two on the near side, and the match's own score in the middle: the record is kept between two players, not two pairs.
 * Which pair won is seen before anything is read (Jan 1, Robert: "doubles need to specify who won a bit better"): their names turn
 * green with a trophy, the other pair's photos faded, and each set's games on its own pair's side.
 * Only you see this page.
 */
export default function HeadToHead() {
  const params = useLocalSearchParams<{ session?: string; with?: string; across?: string; beside?: string; names?: string; next?: string; post?: string; hit?: string }>();
  const { currentUserId: me, currentUser, users, sessions, sessionTags, blockedIds, blockedMeIds, actions } = useApp();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const dark = pageIsDark();
  const ink = dark ? SOFT_DARK : SOFT;
  const session = params.session ? sessions.find((s) => s.id === params.session && s.userId === me) : undefined;

  // While it is open for a match, adding that match's score comes back here.
  useEffect(() => { headToHeadOpen(params.session ?? null); return () => headToHeadOpen(null); }, [params.session]);

  const people = (ids: string | undefined): Person[] => (ids ? ids.split(',') : []).filter((id) => !blockedIds.includes(id) && !blockedMeIds.includes(id))
    .map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u).map((u) => ({ key: u.id, name: firstOf(u.name), user: u }));
  const typed: Person[] = (params.names ? params.names.split(',') : []).map((n) => ({ key: `name:${n}`, name: n }));
  const across = people(params.with ?? params.across);
  // A hit's log has its people's names as words too: nobody is shown twice.
  const named = [...across, ...people(params.beside)].map((p) => p.name.toLowerCase());
  const them = [...across, ...typed.filter((t) => !named.includes(t.name.split(' ')[0].toLowerCase()))].slice(0, 2);
  const us: Person[] = [...(currentUser ? [{ key: currentUser.id, name: firstOf(currentUser.name), user: currentUser }] : []), ...people(params.beside)].slice(0, 2);
  const single = us.length === 1 && them.length === 1;
  const other = single ? them[0] : undefined;
  const otherId = other?.user?.id;

  // Each half's photo. With none at all, the faces and the number sit together in the middle instead.
  const [broken, setBroken] = useState<string[]>([]);
  const own = [useHalfPhoto(us[0]?.key, us[0]?.user?.id), useHalfPhoto(us[1]?.key, us[1]?.user?.id)];
  const theirs = [useHalfPhoto(them[0]?.key, them[0]?.user?.id), useHalfPhoto(them[1]?.key, them[1]?.user?.id)];
  const good = (photo: PickedPhoto | null) => (photo && !broken.includes(photo.uri) ? photo : null);
  const bare = single && !good(own[0].photo) && !good(theirs[0].photo);

  // Whose half was tapped while it holds a photo with more than one thing to do about it.
  const [menuFor, setMenuFor] = useState<Person | null>(null);
  const [menuUp, setMenuUp] = useState(false);
  // Just picked: says it can be slid until it has been (most photos are wide, and a half is tall).
  const [justPicked, setJustPicked] = useState(false);
  const { status: bankStatus, open: bankOpen } = usePhotoBank();
  const share = async (photo: PickedPhoto) => {
    try { await setMatchPhoto(photo); } catch (e) { showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' }); }
  };
  const change = async (p: Person) => {
    const mine = p.user?.id === me;
    // With a bank, your own pick is your match photo, which other players can see: said before it is picked.
    const shares = mine && bankStatus === 'ready';
    const photo = await pickFromBank({ title: mine ? 'Your photo' : `Photo for ${p.name}`, line: shares ? (bankOpen ? 'It joins your photo bank, and players you have a confirmed match with see it here.' : 'Players you have a confirmed match with see it too.') : 'Only you see it here.' });
    if (!photo || !me) return;
    setJustPicked(true);
    if (shares) await share(photo); else setHalfHere(me, p.key, photo);
  };
  /** Slid sideways: a photo they see stays shared as it now sits; any other is kept on this phone, and shared with nobody. */
  const slid = (p: Person, h: ReturnType<typeof useHalfPhoto>, photo: PickedPhoto) => {
    setJustPicked(false);
    if (p.user?.id === me && h.shared) void share(photo); else if (me) setHalfHere(me, p.key, photo);
  };
  const tapped = (p: Person, h: ReturnType<typeof useHalfPhoto>) => {
    // A moment, until it is known whether a photo of yours is marked already: that one would win over this pick.
    if (p.user?.id === me && bankStatus === 'loading') return;
    if (p.user?.id === me || !good(h.photo)) { void change(p); return; }
    setMenuFor(p);
    setMenuUp(true);
  };
  const menuHalf = menuFor ? [...us.map((p, i) => ({ p, h: own[i] })), ...them.map((p, i) => ({ p, h: theirs[i] }))].find((x) => x.p.key === menuFor.key) : undefined;
  const menu: MenuSheetItem[] = menuHalf && me ? [
    { icon: 'images-outline', label: 'Use one of my photos', note: 'Only you see it here', onPress: () => afterMenu(() => { void change(menuHalf.p); }) },
    ...(menuHalf.h.mine ? [{ icon: 'close-circle-outline' as const, label: 'Take my photo off', onPress: () => { setJustPicked(false); setHalfHere(me, menuHalf.p.key, null); } }] : []),
    // A photo they chose themselves: it can be reported from where it is seen.
    ...(!menuHalf.h.mine && menuHalf.p.user ? [{ icon: 'flag-outline' as const, label: 'Report this photo', danger: true, onPress: () => { const u = menuHalf.p.user!; confirmReport('photo', () => afterReport(actions.reportUser(u.id, `profile:${u.id}`, 'Their match photo, on the head to head screen'), u, actions), true); } }] : []),
  ] : [];
  const half = (p: Person, h: ReturnType<typeof useHalfPhoto>, pair?: { us: boolean; at: number }) => (
    <Half key={p.key} person={p} isMe={p.user?.id === me} photo={good(h.photo)} waiting={h.waiting} place={pair ? (pair.at ? 'right' : 'left') : undefined} result={!pair || !settled ? undefined : winner === pair.us ? 'won' : 'lost'} bare={bare} top={pair?.us ? 0 : insets.top} onPress={() => tapped(p, h)} onSlid={p.user?.id === me || h.mine ? (photo) => slid(p, h, photo) : undefined} onBroken={(uri) => setBroken((was) => (was.includes(uri) ? was : [...was, uri]))} />
  );

  // What they have both confirmed, from the server; "failed" when it can't be had.
  const [known, setKnown] = useState<Known | 'failed' | null>(null);
  useEffect(() => {
    if (!otherId) return undefined;
    let on = true;
    const timer = setTimeout(() => { if (on) setKnown((k) => k ?? 'failed'); }, WAIT_MS);
    void actions.headToHead(otherId).then((h) => { if (on) setKnown(h ?? 'failed'); }).catch(() => { if (on) setKnown((k) => k ?? 'failed'); });
    return () => { on = false; clearTimeout(timer); };
  }, [otherId, session?.won, scoreText(session?.sets)]); // eslint-disable-line react-hooks/exhaustive-deps

  const record = useMemo<RecordNow | null>(() => {
    if (!me || !other) return null;
    if (!otherId) return recordAgainstName({ me, name: other.name, sessions, session });
    return known && known !== 'failed' ? recordAgainst({ known, me, other: otherId, sessions, tags: sessionTags, session }) : null;
  }, [me, other?.key, otherId, known, sessions, sessionTags, session]); // eslint-disable-line react-hooks/exhaustive-deps

  const winner = session ? setsWinner(session.sets) ?? session.won : undefined;
  const scored = !!session?.sets?.length;
  const counted = !!session && scored && winner !== undefined;
  // The number turns over once it is known, and again when a score is added from here.
  const turns = !!record && counted && (record.was.wins !== record.wins || record.was.losses !== record.losses);
  const [turned, setTurned] = useState(false);
  useEffect(() => {
    if (!turns) return undefined;
    const t = setTimeout(() => { setTurned(true); if (winner) haptics.reward(); else haptics.tick(); }, TURN_AT);
    return () => clearTimeout(t);
  }, [turns]); // eslint-disable-line react-hooks/exhaustive-deps

  // Doubles: the score stands a moment, then who won it shows.
  const pairs = !single && counted;
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!pairs) return undefined;
    const t = setTimeout(() => { setSettled(true); if (winner) haptics.reward(); else haptics.tick(); }, TURN_AT);
    return () => clearTimeout(t);
  }, [pairs]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!them.length || !currentUser) return <Nobody ink={ink} dark={dark} top={insets.top} />;

  const shown = record ? (turns && !turned ? record.was : record) : null;
  const score = scored ? scoreText(session!.sets) : '';
  const answering = !!otherId && known === null;

  // ---------------------------------------------------------------- the words under the photos
  const they = them.map((p) => p.name).join(' and ');
  const last = known && known !== 'failed' ? known.last : undefined;
  const won = us.length > 1 ? 'You two won' : 'You won';
  const title = !session ? recordLine(record, they) ?? (answering ? ' ' : `You and ${they}`)
    : !scored ? 'What was the score?'
    : winner === undefined ? score
    : winner ? `${won} ${score}` : `${they} won ${scoreText(flipSets(session.sets!))}`;
  // From a hit, they are asked from the post page that Continue opens, not before.
  const asked = !params.hit || sessionTags.some((t) => t.sessionId === session?.id);
  const first = !!record && counted && record.was.wins + record.was.losses === 0;
  const line = !session ? (last ? `Last: ${last.won ? 'Won' : 'Lost'} ${scoreText(last.sets)}, ${dayWords(last.day)}` : ' ')
    : !scored ? (single ? `Add it and this match counts against ${they}.` : 'Add it and it goes with this match.')
    : winner === undefined ? 'Nobody won this one, so your record stays as it is.'
    : [first ? (record?.waiting ? 'Your first match.' : `Your first match against ${they}.`) : '', record?.waiting ? `${they} will be asked to confirm it${asked ? '' : ' once you finish'}.` : ''].filter(Boolean).join(' ') || (single && record ? recordLine(record, they) ?? ' ' : ' ');

  const note = justPicked ? 'Slide the photo sideways to fit.' : line;
  const go = () => {
    if (params.next === 'post' && session) router.replace({ pathname: '/compose', params: { session: session.id, ...(params.hit ? { hit: params.hit } : {}) } });
    else if (params.next === 'share' && params.post) router.replace({ pathname: '/share-session', params: { post: params.post, posted: '1' } });
    else goBack();
  };
  const canAsk = !session && !!otherId && actions.canMessage(otherId);

  // A computer: the phone's shape in the middle of the page, not two photos stretched across it.
  const column = width > 600 ? Math.min(560, Math.round(height * 0.62)) : undefined;
  const spoken = shown ? `You ${record!.wins}, ${they} ${record!.losses}` : score ? spokenScore(session!.sets) : '';

  return (
    <View style={[styles.page, { backgroundColor: ink.base }]}>
      <SoftGround dark={dark} strength={0.5} />
      <View style={[styles.column, column ? { width: column } : styles.full]}>
        <View style={[styles.photos, !single && styles.court]}>
          {single ? (
            <>
              <Reanimated.View entering={FadeInLeft.duration(360).easing(EASE_OUT)} style={styles.half}>{half(us[0]!, own[0]!)}</Reanimated.View>
              <Reanimated.View entering={FadeInRight.duration(360).easing(EASE_OUT)} style={styles.half}>{half(them[0]!, theirs[0]!)}</Reanimated.View>
            </>
          ) : (
            <>
              <Reanimated.View entering={FadeInUp.duration(360).easing(EASE_OUT)} style={styles.pair}>{them.map((p, i) => half(p, theirs[i], { us: false, at: i }))}</Reanimated.View>
              <Net color={ink.words} />
              <Reanimated.View entering={FadeInDown.duration(360).easing(EASE_OUT)} style={styles.pair}>{us.map((p, i) => half(p, own[i], { us: true, at: i }))}</Reanimated.View>
            </>
          )}
          {shown || (!answering && score) ? (
            <View pointerEvents="none" style={[styles.middle, bare && styles.middleBare]}>
              <Reanimated.View entering={ZoomIn.delay(220).duration(300).easing(EASE_OUT)} accessible accessibilityLabel={spoken} style={[styles.pill, pairs && styles.board]}>
                {shown ? (
                  <>
                    <Turning value={shown.wins} />
                    <Text maxFontSizeMultiplier={1} style={styles.number}>–</Text>
                    <Turning value={shown.losses} />
                  </>
                ) : pairs ? [1, 0].map((side) => (
                  <View key={side} style={styles.row}>
                    {session!.sets!.map((set, i) => <Text key={i} maxFontSizeMultiplier={1} style={[styles.games, set[side ? 1 : 0] < set[side ? 0 : 1] && styles.fewer]}>{set[side]}</Text>)}
                  </View>
                )) : <Text maxFontSizeMultiplier={1} numberOfLines={1} style={styles.score}>{score}</Text>}
              </Reanimated.View>
            </View>
          ) : null}
        </View>
        <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.words}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.CARD} numberOfLines={2} style={[styles.title, { color: ink.ink }]}>{title}</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.line, { color: ink.words }]}>{note}</Text>
          </View>
          {session && !scored ? (
            <>
              <Submit label="Add the score" onPress={() => router.push({ pathname: '/log-session', params: { edit: session.id, focus: 'score' } })} />
              <Pressable accessibilityRole="button" onPress={go} style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}><Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.quietText, { color: ink.words }]}>Not now</Text></Pressable>
            </>
          ) : canAsk ? <Submit label={last ? 'Rematch' : 'Ask to hit'} onPress={() => startRematch(otherId!, last?.sets)} />
            : <Submit label={session ? 'Continue' : 'Done'} onPress={go} />}
        </View>
      </View>
      <MenuSheet visible={menuUp} onClose={() => setMenuUp(false)} title={menuFor?.name} items={menu} />
      {!session ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => goBack()} style={({ pressed }) => [styles.close, { top: insets.top + 8 }, pressed && styles.pressed]}>
          <Ionicons name="close" size={22} color={SOFT.ink} />
        </Pressable>
      ) : null}
    </View>
  );
}

const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;

/** One player's half: their match photo, or their profile picture on a soft ground. */
function Half({ person, isMe, photo, waiting, place, result, bare, top, onPress, onSlid, onBroken }: { person: Person; isMe: boolean; photo: PickedPhoto | null; waiting: boolean; /** Doubles: which of the two partners. */ place?: 'left' | 'right'; /** Doubles: how this half's pair did, once it shows. */ result?: 'won' | 'lost'; bare: boolean; top: number; onPress: () => void; /** Yours to move: where it was slid to. */ onSlid?: (photo: PickedPhoto) => void; onBroken: (uri: string) => void }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  // A sideways slide moves the photo inside its half, and is kept as the finger lifts.
  const [moved, setMoved] = useState<{ uri: string; x: number } | null>(null);
  const from = useRef(0);
  const now = useRef({ photo, box, onSlid, x: 0.5 });
  const x = photo ? (moved?.uri === photo.uri ? moved.x : photo.focus.x) : 0.5;
  now.current = { photo, box, onSlid, x };
  const spare = () => {
    const { photo: p, box: b } = now.current;
    return p && p.width && p.height ? { whole: p.width * Math.max(b.w / p.width, b.h / p.height), half: b.w } : null;
  };
  const slide = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => { const s = spare(); return !!now.current.onSlid && !!s && s.whole > s.half + 2 && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy); },
    onPanResponderGrant: () => {
      const s = spare();
      if (!s) return;
      // From where it is drawn: past an edge, the saved point can be further out than the photo can go.
      const edge = s.half / 2 / s.whole;
      from.current = Math.min(1 - edge, Math.max(edge, now.current.x));
    },
    onPanResponderMove: (_, g) => {
      const s = spare();
      if (!s || !now.current.photo) return;
      const edge = s.half / 2 / s.whole;
      setMoved({ uri: now.current.photo.uri, x: Math.min(1 - edge, Math.max(edge, from.current - g.dx / s.whole)) });
    },
    onPanResponderRelease: () => { const { photo: p, onSlid: done, x: at } = now.current; if (p && done) done({ ...p, focus: { ...p.focus, x: at } }); },
    onPanResponderTerminationRequest: () => false,
  }), []);
  const won = result === 'won';
  const name = (
    <Reanimated.View key={won ? 'won' : 'name'} entering={won ? ZoomIn.duration(260).easing(EASE_OUT) : undefined} style={[styles.tag, won && styles.tagWon]}>
      {won ? <Ionicons name="trophy" size={15} color={SOFT.base} /> : null}
      <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={[styles.tagText, won && styles.tagWonText]}>{person.name}</Text>
    </Reanimated.View>
  );
  return (
    <View {...slide.panHandlers} style={styles.cell}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${person.name}${won ? ', won' : ''}. ${photo ? 'Change' : 'Add'} ${isMe ? 'your photo' : 'their photo'}`}
      onPress={onPress}
      onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (w !== box.w || h !== box.h) setBox({ w, h }); }}
      style={styles.inside}
    >
      {photo && box.w ? (
        <CutPhoto photo={{ ...photo, focus: { ...photo.focus, x } }} width={box.w} height={box.h} style={StyleSheet.absoluteFill} onError={() => onBroken(photo.uri)} />
      ) : waiting || photo ? null : (
        <View style={[styles.face, place ? styles.facePair : bare ? styles.faceBare : null]}>
          <Avatar name={person.user?.name ?? person.name} seed={person.user?.avatarSeed ?? person.name} uri={person.user?.avatarUrl} size={place ? 88 : 116} />
          {bare ? name : null}
        </View>
      )}
      {result === 'lost' ? <Reanimated.View pointerEvents="none" entering={FadeIn.duration(360)} style={[StyleSheet.absoluteFill, styles.faded]} /> : null}
      <View style={[styles.camera, place === 'right' ? styles.cameraRight : styles.cameraLeft, { top: top + 12 }]}><Ionicons name={photo ? 'camera-outline' : 'add'} size={photo ? 17 : 20} color={SOFT.ink} /></View>
      {bare ? null : <View style={[styles.tagRow, place && (place === 'left' ? styles.tagLeft : styles.tagRight)]}>{name}</View>}
    </Pressable>
    </View>
  );
}

/** The net between the two pairs: its white tape, and the mesh under it. */
function Net({ color }: { color: string }) {
  const [w, setW] = useState(0);
  const step = 9;
  const down = Array.from({ length: Math.ceil(w / step) }, (_, i) => `M${i * step + 4} 6V38`).join('');
  const over = [15, 24, 33].map((y) => `M0 ${y}H${w}`).join('');
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onLayout={(e) => setW(Math.ceil(e.nativeEvent.layout.width))} style={styles.net}>
      {w ? <Svg width={w} height={38} style={StyleSheet.absoluteFill}><Path d={down + over} stroke={color} strokeOpacity={0.7} strokeWidth={1.1} /></Svg> : null}
      <View style={styles.tape} />
    </View>
  );
}

/** One side of the record: the old number leaves upward as the new one comes up under it. */
function Turning({ value }: { value: number }) {
  return (
    <View style={styles.turning}>
      <Reanimated.Text key={value} entering={FadeInDown.duration(260).easing(EASE_OUT)} exiting={FadeOutUp.duration(160)} maxFontSizeMultiplier={1} style={styles.number}>{value}</Reanimated.Text>
    </View>
  );
}

function Nobody({ ink, dark, top }: { ink: typeof SOFT | typeof SOFT_DARK; dark: boolean; top: number }) {
  const { ready } = useApp();
  return (
    <View style={[styles.page, styles.centered, { paddingTop: top }]}>
      <SoftGround dark={dark} strength={0.5} />
      {ready ? (
        <View style={styles.nobody}>
          <Text style={[styles.line, { color: ink.words }]}>This player isn’t available.</Text>
          <Submit label="Done" onPress={() => goBack()} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  nobody: { width: '100%', maxWidth: 480, gap: spacing.lg, paddingHorizontal: spacing.xl },
  column: { flex: 1, alignSelf: 'center' },
  full: { width: '100%' },
  photos: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 5 },
  // Them across the net, you two on your own side of it, as it looks from your end of the court.
  court: { flexDirection: 'column', gap: 0 },
  pair: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 5 },
  net: { height: 38, overflow: 'hidden', backgroundColor: 'rgba(15, 20, 25, 0.16)' },
  tape: { height: 6, borderRadius: 1, backgroundColor: '#FFFFFF', boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.3)' },
  half: { flex: 1, minWidth: 0, gap: 5 },
  inside: { flex: 1 },
  cell: { flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden' },
  // Just over the number, which is in the middle; lower when there are no photos, so the faces and it sit together.
  face: { position: 'absolute', left: 0, right: 0, bottom: '50%', marginBottom: 58, alignItems: 'center', gap: spacing.md },
  faceBare: { bottom: '42%' },
  facePair: { top: 0, bottom: 0, marginBottom: 0, justifyContent: 'center', paddingBottom: spacing.xl },
  // The names sit low on each half, as on 98, clear of the number in the middle.
  // Says the half can be tapped for another photo.
  cameraLeft: { left: 12 },
  cameraRight: { right: 12 },
  camera: { position: 'absolute', width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: SOFT.base, boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.14)' },
  tagRow: { position: 'absolute', left: spacing.sm, right: spacing.sm, bottom: spacing.lg, alignItems: 'center' },
  // In doubles the number is where four photos meet, so the names keep to the outer edges.
  tagLeft: { alignItems: 'flex-start', right: 64 },
  tagRight: { alignItems: 'flex-end', left: 64 },
  tag: { maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: SOFT.base, boxShadow: '0px 2px 10px rgba(0, 0, 0, 0.12)' },
  tagText: { ...font('600'), fontSize: 16, color: SOFT.ink },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  middleBare: { top: '16%' },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minWidth: 148, maxWidth: '86%', height: 76, paddingHorizontal: 24, borderRadius: 38, backgroundColor: SOFT.base, boxShadow: '0px 6px 22px rgba(0, 0, 0, 0.22)' },
  turning: { overflow: 'visible' },
  number: { ...font('500'), fontSize: 48, lineHeight: 56, letterSpacing: -2, color: SOFT.ink, fontVariant: ['tabular-nums'] },
  score: { ...font('500'), fontSize: 26, letterSpacing: -0.8, color: SOFT.ink, fontVariant: ['tabular-nums'] },
  // Each pair's games on its own side of the net, a set a column.
  board: { flexDirection: 'column', minWidth: 0, height: 'auto', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 26 },
  row: { flexDirection: 'row' },
  games: { ...font('600'), width: 38, fontSize: 32, lineHeight: 40, letterSpacing: -1, textAlign: 'center', color: SOFT.ink, fontVariant: ['tabular-nums'] },
  fewer: { ...font('400'), color: SOFT.words, opacity: 0.6 },
  tagWon: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: SOFT.green },
  tagWonText: { flexShrink: 1, color: SOFT.base },
  faded: { backgroundColor: SOFT.base, opacity: 0.55 },
  foot: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.lg },
  words: { alignItems: 'center', gap: 4 },
  title: { ...font('600'), fontSize: 24, lineHeight: 30, letterSpacing: -0.6, textAlign: 'center', fontVariant: ['tabular-nums'] },
  line: { ...typography.body, textAlign: 'center' },
  quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: -spacing.sm },
  quietText: { ...typography.bodyStrong },
  close: { position: 'absolute', right: spacing.lg, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: SOFT.base },
  pressed: { opacity: PRESS_DIM },
});
