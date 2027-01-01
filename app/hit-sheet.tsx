import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { DragSheet } from '@/components/DragSheet';
import { Avatar, Field } from '@/components/ui';
import { LengthPicker } from '@/components/session/LengthPicker';
import { Chips, Section, SheetTitle, Submit, formBody } from '@/components/sheet/SheetForm';
import { ScoreField } from '@/components/session/ScoreField';
import { readScore, scoreText } from '@/features/activity/score';
import { isActive, tagsOnSession } from '@/features/activity/sessionTags';
import { headToHeadAfter } from '@/features/headToHead/record';
import type { HitRequest, ID, SessionPlayer, User } from '@/data/types';
import { hitWhenHere } from '@/features/hits/courtClock';
import { keepHitPrefill, prefillFor } from '@/features/hits/followUp';
import { goodHit, guessMinutes, matesOf, namesInWords } from '@/features/hits/plays';
import { useMyHit } from '@/features/hits/useMyHit';
import { shownName } from '@/features/people/shownName';
import { goBack } from '@/lib/goBack';
import * as haptics from '@/lib/haptics';
import { KeyboardScrollContext, useFormKeyboard } from '@/lib/keyboardScroll';
import { show as showToast } from '@/lib/toast';
import { useApp } from '@/store/AppContext';
import { TextScale } from '@/theme/textScale';
import { PRESS_DIM } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { colors, font, spacing, typography } from '@/theme';

/**
 * A hit's own small sheet (Dec 31, Robert's pick "Yes, one tap logs it for everyone"; features/hits/plays), one question
 * at a time: `step=ask` "Did you hit with Mira?", once a hit is over; `step=finish` the same while it is still on (Community's list, the Session sheet); `step=start` how long you're playing, and the clock;
 * `step=after` how long it was and a note, on the way from "Good hit" to sharing it.
 */
export default function HitSheet() {
  const params = useLocalSearchParams<{ hit?: string; step?: string }>();
  const { currentUserId } = useApp();
  const hit = useMyHit(params.hit);
  if (!currentUserId) return null;
  if (params.step === 'after') return <After hitId={params.hit ?? ''} hit={hit} me={currentUserId} />;
  if (!hit) return <Gone />;
  return params.step === 'start' ? <Start hit={hit} me={currentUserId} /> : <Ask hit={hit} me={currentUserId} on={params.step === 'finish'} />;
}

/** Who was unticked as not coming, for this run of the app: never offered as your partner or your opponent after. */
const didntCome = new Map<ID, ID[]>();

const REFUSED: Partial<Record<string, string>> = {
  called_off: 'This hit was called off.', nobody_joined: 'Nobody else is in this hit.', not_yet: 'It hasn’t started yet.',
  too_late: 'It was too long ago. You can still log it yourself.', not_in_hit: 'You’re not in this hit any more.', finished: 'This hit is already finished.',
};
const refused = (why: string) => { haptics.reject(); showToast({ title: REFUSED[why] ?? 'That didn’t save', ...(REFUSED[why] ? {} : { body: 'Check your connection and try again.' }), icon: 'alert-circle-outline' }); };

/** A sheet as tall as what is in it, that can go on to a page once it has slid away. */
function Sheet({ title, line, children }: { title: string; line?: string; children: (leave: (to?: Href) => void) => React.ReactNode }) {
  const [closeSignal, setCloseSignal] = useState(0);
  const [h, setH] = useState(0);
  const next = useRef<Href | null>(null);
  const keyboard = useFormKeyboard();
  const leave = (to?: Href) => { next.current = to ?? null; setCloseSignal((n) => n + 1); };
  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={() => { if (next.current) router.replace(next.current); else goBack(); }} peekFraction={0.8} waitForFit contentHeight={h || undefined}
      header={<SheetTitle title={title} line={line} lines={2} onClose={() => leave()} />}>
      <KeyboardScrollContext.Provider value={keyboard.reveal}>
        <ScrollView ref={keyboard.scroller} contentContainerStyle={formBody} keyboardShouldPersistTaps="handled" onScrollBeginDrag={keyboard.letGo} onContentSizeChange={(_, n) => { keyboard.contentChanged(); const r = Math.ceil(n); if (r !== h) setH(r); }}>
          {children(leave)}
        </ScrollView>
      </KeyboardScrollContext.Provider>
    </DragSheet>
  );
}

function Gone() {
  return <Sheet title="This hit isn’t available" line="It’s over, or it was called off.">{(leave) => <Submit label="OK" onPress={() => leave()} />}</Sheet>;
}

const useMates = (hit: HitRequest, me: ID): User[] => {
  const { users, blockedIds, blockedMeIds } = useApp();
  return matesOf(hit, me, [...blockedIds, ...blockedMeIds]).map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u);
};
const first = (u: User) => u.name.split(' ')[0];
const whereWhen = (h: HitRequest) => `${hitWhenHere(h)} · ${h.place.name}`;

/* ------------------------------------------------------------ Did you hit with Mira? */

function Ask({ hit, me, on }: { hit: HitRequest; me: ID; on: boolean }) {
  const styles = useThemedStyles(styleDefinitions);
  const { hitPlays, actions } = useApp();
  const mates = useMates(hit, me);
  const [absent, setAbsent] = useState<ID[]>([]);
  const [busy, setBusy] = useState(false);
  const group = mates.length > 1;
  const title = on ? (mates.length === 1 ? `Finish your hit with ${first(mates[0])}?` : 'Finish your hit?') : mates.length === 1 ? `Did you hit with ${first(mates[0])}?` : 'Did you all hit?';
  const yes = async (leave: (to?: Href) => void) => {
    if (busy) return;
    setBusy(true);
    const said = await actions.playHit(hit.id, { minutes: guessMinutes(hit, hitPlays[hit.id]), absent });
    setBusy(false);
    if (!said.ok) { refused(said.why); return; }
    didntCome.set(hit.id, absent);
    leave(goodHit(hit.id));
  };
  const no = async (leave: (to?: Href) => void) => {
    if (busy) return;
    setBusy(true);
    const said = await actions.hitDidntHappen(hit.id);
    setBusy(false);
    if (!said.ok) { refused(said.why); return; }
    leave();
  };
  return (
    <Sheet title={title} line={whereWhen(hit)}>
      {(leave) => (
        <>
          {group ? (
            <View>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>Untick anyone who didn’t come.</Text>
              {mates.map((u) => {
                const came = !absent.includes(u.id);
                return (
                  <Pressable key={u.id} accessibilityRole="checkbox" accessibilityState={{ checked: came }} accessibilityLabel={`${shownName(u)} came`} onPress={() => { haptics.tap(); setAbsent((was) => (came ? [...was, u.id] : was.filter((x) => x !== u.id))); }} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                    <Avatar name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={40} />
                    <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.name, !came && styles.off]} numberOfLines={1}>{shownName(u)}</Text>
                    <Ionicons name={came ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={came ? colors.brand : colors.textFaint} />
                  </Pressable>
                );
              })}
            </View>
          ) : <Faces mates={mates} me={me} />}
          <View style={styles.foot}>
            <Submit label={on ? 'Finish hit' : 'Yes, we played'} busyLabel={on ? 'Finishing…' : 'Logging…'} busy={busy} onPress={() => { void yes(leave); }} />
            {on ? <Quiet label="Still playing" onPress={() => leave()} /> : <Quiet label="No, it didn’t happen" onPress={() => { void no(leave); }} />}
            <Text maxFontSizeMultiplier={TextScale.CARD} style={[styles.small, styles.center]}>{on ? 'This logs' : 'Yes logs'} it for {group ? 'everyone ticked' : 'both of you'}. Only each of you sees your own.</Text>
          </View>
        </>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------ Start your hit */

type Length = '60' | '90' | '120' | 'none';
const LENGTHS: { value: Length; label: string; a11y: string }[] = [
  { value: '60', label: '1h', a11y: '1 hour' }, { value: '90', label: '1h 30m', a11y: '1 hour 30 minutes' }, { value: '120', label: '2h', a11y: '2 hours' }, { value: 'none', label: 'No limit', a11y: 'No limit' },
];

function Start({ hit, me }: { hit: HitRequest; me: ID }) {
  const styles = useThemedStyles(styleDefinitions);
  const { actions } = useApp();
  const mates = useMates(hit, me);
  const [length, setLength] = useState<Length>('90');
  // Four equal chips cut "1h 30m" short on a small phone: there each is as wide as its words.
  const roomy = useWindowDimensions().width >= 360;
  const [busy, setBusy] = useState(false);
  const start = async (leave: (to?: Href) => void) => {
    if (busy) return;
    setBusy(true);
    const said = await actions.startHitClock(hit.id, length === 'none' ? null : Number(length));
    setBusy(false);
    if (!said.ok) { refused(said.why); return; }
    haptics.commit();
    leave('/hit-clock');
  };
  return (
    <Sheet title="Start your hit" line={whereWhen(hit)}>
      {(leave) => (
        <>
          <Faces mates={mates} me={me} line={mates.length > 1 ? 'One clock for everyone' : 'One clock for both of you'} />
          <Section title="How long are you playing?">
            <Chips soft fill={roomy} options={LENGTHS} value={length} onChange={(v) => { if (v) setLength(v); }} label="How long are you playing?" />
          </Section>
          <View style={styles.foot}>
            <Submit label="Start the clock" busyLabel="Starting…" busy={busy} onPress={() => { void start(leave); }} />
            {/* Practicing on your own before it, say: its own clock, nothing to do with the hit. */}
            <Quiet label="Not this hit? Start something else" onPress={() => leave('/start-session?other=1')} />
          </View>
        </>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------ How was it? */

function After({ hitId, hit, me }: { hitId: ID; hit?: HitRequest; me: ID }) {
  const { hitPlays, sessions, sessionTags, users, blockedIds, blockedMeIds, actions } = useApp();
  const session = sessions.find((s) => s.userId === me && (s.id === hitPlays[hitId]?.sessionId || s.hitId === hitId));
  const [minutes, setMinutes] = useState<number | null>(session?.minutes ?? null);
  // What it says already ("At Alder Park") stays, after what you write.
  const [was] = useState(session?.note ?? '');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  // A match has its score here, and then the two of you side by side (app/head-to-head, Jan 1, 2027).
  const match = session?.kind === 'match';
  const saved = scoreText(session?.sets, true);
  // As saved until typed in: the log may come after this sheet has opened.
  const [typedScore, setScore] = useState<string | null>(null);
  const score = typedScore ?? saved;
  const typed = readScore(score);
  const [asked, setAsked] = useState(false);
  // Who was there: the hit's people, but anyone unticked as not coming.
  const gone = didntCome.get(hitId) ?? [];
  const there = match && hit ? matesOf(hit, me, [...blockedIds, ...blockedMeIds]).map((id) => users.find((u) => u.id === id)).filter((u): u is User => !!u).filter((u) => !gone.includes(u.id)) : [];
  // Doubles: the app can't know who was on your side, so it asks. Nothing is picked for you: a guess would hand someone the wrong result.
  const ever = session ? tagsOnSession(sessionTags, session.id, me, true) : [];
  const teams = match && !ever.length && there.length > 1 && there.length < 4;
  const [partner, setPartner] = useState<ID | 'none' | null>(null);
  if (!session) return <Gone />;
  const next = async (leave: (to?: Href) => void) => {
    if (busy) return;
    if (teams && !partner) { setAsked(true); haptics.reject(); return; }
    if (match && typed.problem) { setAsked(true); haptics.reject(); return; }
    setBusy(true);
    try {
      if (match && typedScore !== null && scoreText(typed.sets) !== scoreText(session.sets)) await actions.setSessionScore(session.id, typed.sets ?? null);
      if (minutes && minutes !== session.minutes) await actions.setSessionTime(session.id, { day: session.day, minutes });
      if (words.trim()) await actions.setSessionNote(session.id, [words.trim(), was].filter(Boolean).join(' · '));
    } catch (e) {
      setBusy(false);
      haptics.reject();
      showToast({ title: e instanceof Error ? e.message : 'That didn’t save. Try again.', icon: 'alert-circle-outline' });
      return;
    }
    setBusy(false);
    const sides: SessionPlayer[] = ever.length ? ever.filter(isActive).map((t) => ({ id: t.taggedId, role: t.role }))
      : there.length < 4 ? there.map((u) => ({ id: u.id, role: u.id === partner ? 'partner' as const : 'opponent' as const })) : [];
    if (hit) {
      const prefill = prefillFor(hit, me, users);
      // On to its post page with the same people on the same sides, asked to confirm from there as ever.
      keepHitPrefill(match && there.length ? { ...prefill, playerIds: there.map((u) => u.id), others: there.length + (hit.hiddenJoins ?? 0), sides } : prefill);
    }
    leave(headToHeadAfter({ sessionId: session.id, kind: session.kind, players: sides, text: sides.length ? '' : session.opponent, after: { to: 'post', hit: hitId } }) ?? { pathname: '/compose', params: { session: session.id, hit: hitId } });
  };
  return (
    <Sheet title="How was it?" line="Only you see this until you share it.">
      {(leave) => (
        <>
          {match ? (
            <Section title="Score (optional)">
              <ScoreField value={score} onChange={(next) => { setAsked(false); setScore(next); }} />
              {asked && typed.problem ? <Text accessibilityRole="alert" maxFontSizeMultiplier={TextScale.CARD} style={{ ...typography.small, color: colors.danger }}>{typed.problem}</Text> : null}
            </Section>
          ) : null}
          {teams ? (
            <Section title="Who was your partner?">
              <Chips soft fill options={[...there.map((u) => ({ value: u.id, label: first(u), a11y: first(u) })), ...(there.length === 2 ? [{ value: 'none', label: 'Nobody', a11y: 'Nobody' }] : [])]} value={partner ?? undefined} onChange={(v) => { if (v) { setAsked(false); setPartner(v); } }} label="Who was your partner?" />
              {asked && !partner ? <Text accessibilityRole="alert" maxFontSizeMultiplier={TextScale.CARD} style={{ ...typography.small, color: colors.danger }}>Pick who was on your side.</Text> : null}
            </Section>
          ) : null}
          <Section title="How long did you play?"><LengthPicker minutes={minutes} onChange={setMinutes} /></Section>
          <Section title="Note (optional)">
            <Field soft accessibilityLabel="Note" value={words} onChangeText={setWords} placeholder="What went well?" maxLength={200} multiline />
          </Section>
          <Submit label="Next" busyLabel="Saving…" busy={busy} onPress={() => { void next(leave); }} />
        </>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------------------ parts */

/** You and them, side by side. */
function Faces({ mates, me, line }: { mates: User[]; me: ID; line?: string }) {
  const styles = useThemedStyles(styleDefinitions);
  const { users } = useApp();
  const mine = users.find((u) => u.id === me);
  const all = [...(mine ? [mine] : []), ...mates].slice(0, 5);
  return (
    <View style={styles.faces}>
      <View style={styles.faceRow}>{all.map((u, i) => <Avatar key={u.id} name={u.name} seed={u.avatarSeed} uri={u.avatarUrl} size={56} style={[styles.face, i > 0 && styles.faceOver]} />)}</View>
      <View style={styles.faceWords}>
        <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{mates.length ? `You and ${mates.length > 3 ? `${mates.length} others` : namesInWords(mates.map(first))}` : 'You'}</Text>
        {line ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.small}>{line}</Text> : null}
      </View>
    </View>
  );
}

function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useThemedStyles(styleDefinitions);
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.quietText}>{label}</Text></Pressable>;
}

const styleDefinitions = StyleSheet.create({
  small: { ...typography.small, color: colors.textMuted },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  name: { ...typography.body, ...font('600'), fontSize: 16, color: colors.text, flex: 1 },
  off: { color: colors.textFaint },
  faces: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  faceRow: { flexDirection: 'row' },
  face: { borderWidth: 2, borderColor: colors.bg },
  faceOver: { marginLeft: -10 },
  faceWords: { flex: 1, minWidth: 0, gap: 2 },
  foot: { gap: spacing.xs },
  quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  quietText: { ...typography.bodyStrong, color: colors.textMuted },
  pressed: { opacity: PRESS_DIM },
});
