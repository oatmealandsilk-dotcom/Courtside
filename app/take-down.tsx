import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AdminsOnly } from '@/components/AdminsOnly';
import { CarouselPhotoRow } from '@/components/CarouselPhotoRow';
import { PaneFade, PickFill, PickGlyph } from '@/components/PickEase';
import { TileCover } from '@/components/TileCover';
import { Avatar, Button, EmptyState, Field, Screen } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import { HeightGlide } from '@/components/ui/HeightGlide';
import { FaceLink } from '@/components/FaceLink';
import type { ID, MediaCrop, TakedownKind, TakedownReason } from '@/data/types';
import { isCarousel, photosOf } from '@/features/compose/carousel';
import { KIND_WORD, TAKEDOWN_REASONS, asKind, noticeFor } from '@/features/moderation/reasons';
import { confirm } from '@/lib/confirm';
import { tileCropLayer } from '@/lib/crop';
import { goBack, useStillInFront } from '@/lib/goBack';
import { useApp } from '@/store/AppContext';
import { colors, radius, spacing, typography } from '@/theme';
import { cutWords } from '@/lib/cutWords';

/** The longest note an admin can leave with "Something else" (the database keeps 200 characters). */
const NOTE_MAX = 200;

/** Where an admin puts each kind back from the thing itself (besides Settings → Admin → Removed). */
const RESTORE_FROM: Record<TakedownKind, string> = {
  post: 'from its … menu',
  hit: 'with the eye button at the top of its page',
  comment: 'by holding it',
  'hit-comment': 'by holding it',
  question: 'with the eye button at the top of the thread',
  answer: 'by holding it',
  'coach-question': 'from its … menu',
  'coach-reply': 'by holding it',
};

/**
 * Take down, for admins only (migration 108): opened from the "…" menu of a
 * post or Instant, a long press on a comment or reply, a thread's or coach
 * question's own menu, or a report. First why (one of eight reasons, with a
 * short note for "Something else"), then one short question before anything
 * happens. What it does is said once, in two lines above the button: who is
 * told (word for word), and that nothing is deleted. Once it goes through,
 * the page closes on "Taken down · Undo". The database refuses anyone who is
 * not an admin, whatever this page shows.
 *
 * Address: /take-down?kind=post|hit|comment|hit-comment|question|answer|coach-question|coach-reply&id=…
 * (&who=<author id> when the app may not hold the item, and &report=<id> from a report).
 */
export default function TakeDown() {
  const styles = useThemedStyles(styleDefinitions);
  const params = useLocalSearchParams<{ kind?: string; id?: string; who?: string; report?: string }>();
  const kind = asKind(params.kind);
  const id = typeof params.id === 'string' ? params.id : '';
  const { posts, stories, comments, questions, answers, coachQuestions, coachReplies, users, currentUser, actions } = useApp();
  const [reason, setReason] = useState<TakedownReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  // Marked down here the moment it is sent, so "already taken down" waits until this page's own try is over.
  const [sent, setSent] = useState(false);
  const inFront = useStillInFront();

  // What is being taken down, as far as this phone holds it: who posted it, a few words, a picture.
  const item = useMemo((): { held?: boolean; authorId?: ID; words?: string; picture?: string; crop?: MediaCrop; photos?: string[]; clip?: boolean; down: boolean } => {
    switch (kind) {
      case 'post': { const p = posts.find((x) => x.id === id); return p ? { held: true, authorId: p.authorId, words: p.body, picture: p.thumbnailUrl ?? p.imageUrl, crop: p.crop, photos: isCarousel(p) ? photosOf(p) : undefined, clip: p.kind === 'clip', down: !!p.removed } : { down: false }; }
      case 'hit': { const st = stories.find((x) => x.id === id); return st ? { held: true, authorId: st.authorId, words: st.caption, picture: st.thumbnailUrl ?? st.imageUrl, down: !!st.removed } : { down: false }; }
      case 'comment': case 'hit-comment': { const c = comments.find((x) => x.id === id); return c ? { held: true, authorId: c.authorId, words: c.body, picture: c.imageUrl, down: !!c.removed } : { down: false }; }
      case 'question': { const q = questions.find((x) => x.id === id); return q ? { held: true, authorId: q.authorId, words: q.title, down: !!q.removed } : { down: false }; }
      case 'answer': { const a = answers.find((x) => x.id === id); return a ? { held: true, authorId: a.authorId, words: a.body, picture: a.media?.thumb ?? (a.media?.kind === 'photo' ? a.media.url : undefined), down: !!a.removed } : { down: false }; }
      case 'coach-question': { const q = coachQuestions.find((x) => x.id === id); return q ? { held: true, authorId: q.authorId, words: q.title, down: !!q.removed } : { down: false }; }
      case 'coach-reply': { const r = coachReplies.find((x) => x.id === id); return r ? { held: true, authorId: r.coachUserId, words: r.body, down: !!r.removed } : { down: false }; }
      default: return { down: false };
    }
  }, [kind, id, posts, stories, comments, questions, answers, coachQuestions, coachReplies]);
  const authorId = item.authorId ?? (typeof params.who === 'string' ? params.who : undefined);
  const author = users.find((u) => u.id === authorId);
  const handle = author ? `@${author.handle}` : 'whoever posted it';

  if (!currentUser?.isAdmin) return <AdminsOnly title="Take down" />;
  if (!kind || !id) {
    return (
      <Screen title="Take down" compactTitle onBack={() => goBack()}>
        <EmptyState icon="lock-closed-outline" title="Nothing to take down here" body="This link is missing what to take down." action={{ label: 'Go to Reports', onPress: () => router.replace('/admin-reports') }} />
      </Screen>
    );
  }

  const word = KIND_WORD[kind];
  const mine = authorId === currentUser.id;
  const told = reason ? noticeFor(kind, reason, item.clip) : null;
  const ready = !!reason && !busy;

  const run = async () => {
    if (!reason || busy) return;
    setBusy(true);
    setSent(true);
    const result = await actions.takeDown(kind, id, reason, {
      note: reason === 'other' ? note : undefined,
      reportId: typeof params.report === 'string' && params.report ? params.report : undefined,
    });
    setBusy(false);
    // The action says how it went in its own toast ("Taken down · Undo", or why not); this page just closes on yes.
    // (Left while it was going: the page you went to stays, sweep Dec 29.)
    if (result === 'done' && inFront()) goBack();
    else setSent(false);
  };
  // The page has said what happens; the question only names who hears what.
  const ask = () => {
    if (!reason) return;
    confirm({
      title: `Take down this ${word}?`,
      message: mine ? 'Only admins will see it.' : `${author ? `@${author.handle}` : 'Its author'} is told: “${told}”`,
      confirmLabel: 'Take down',
      destructive: true,
      onConfirm: run,
    });
  };

  return (
    <Screen title="Take down" compactTitle onBack={() => goBack()}>
      {/* What it is, so there is no doubt which one. */}
      <View style={styles.target}>
        {/* The author's picture opens their profile (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
        {author ? <FaceLink userId={author.id} name={author.name}><Avatar name={author.name} seed={author.avatarSeed} uri={author.avatarUrl} size={36} /></FaceLink> : <View style={styles.noFace}><Ionicons name="person-outline" size={18} color={colors.textMuted} /></View>}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.kind}>{word.charAt(0).toUpperCase() + word.slice(1)}{author ? ` by @${author.handle}` : ''}</Text>
          {item.words?.trim() ? <Text style={styles.words} numberOfLines={3}>{item.words.trim()}</Text> : <Text style={styles.muted}>{item.held ? 'No words with it.' : `This ${word} isn’t loaded here, so there’s nothing to show. You can still take it down.`}</Text>}
          {/* A carousel: every photo, not just the cover, before anyone decides. */}
          <CarouselPhotoRow uris={item.photos} />
        </View>
        {item.picture ? <View style={styles.thumb}><TileCover uri={item.picture} style={tileCropLayer(item, 44 / 55)} accessibilityIgnoresInvertColors /></View> : null}
      </View>

      {item.down && !sent ? (
        <View style={styles.already}>
          <Ionicons name="eye-off-outline" size={18} color={colors.danger} />
          <Text style={[styles.body, { flex: 1 }]}>This {word} is already taken down. You can put it back {RESTORE_FROM[kind]} or from Settings → Admin → Removed.</Text>
        </View>
      ) : (
        <>
          <Text accessibilityRole="header" style={styles.heading}>Which rule does it break?</Text>
          <View style={styles.list} accessibilityRole="radiogroup">
            {TAKEDOWN_REASONS.map((r) => {
              const on = reason === r.code;
              return (
                <Pressable
                  key={r.code}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${r.label}. ${r.hint}`}
                  onPress={() => setReason(r.code)}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                >
                  <PickFill on={on} style={styles.rowOn} />
                  <PickGlyph on={on} color={colors.danger} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>{r.label}</Text>
                    <Text style={styles.muted}>{r.hint}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Fold open={reason === 'other'}>
            {/* Its air folds with it, so its hint never sits on the line below. */}
            <View style={styles.noteBox}>
              <Field
                label="A note for the admins (optional)"
                value={note}
                onChangeText={(t) => setNote(cutWords(t, NOTE_MAX))}
                placeholder="What it breaks, in a few words"
                multiline
                minHeight={72}
                hint={`Only admins see this, never ${mine ? 'anyone else' : handle}. ${NOTE_MAX - note.length} characters left.`}
              />
            </View>
          </Fold>

          {/* What happens, once, before the button: who is told (word for word), and that it can come back. */}
          <View style={styles.what}>
            <Ionicons name={mine ? 'eye-off-outline' : 'notifications-outline'} size={18} color={colors.textMuted} style={styles.whatIcon} />
            {/* Who is told what changes with the reason: the new words fade in and the button under them glides. */}
            <HeightGlide style={{ flex: 1 }}><PaneFade of={reason ?? ''} style={{ gap: 4 }}>
              {mine
                ? <Text style={styles.body}>Only admins will see it.</Text>
                : told
                  ? <Text style={styles.body}>{author ? handle : 'Whoever posted it'} is told: <Text style={styles.quote}>“{told}”</Text></Text>
                  : <Text style={styles.body}>{author ? handle : 'Whoever posted it'} is told which rule it breaks.</Text>}
              <Text style={styles.muted}>Hidden from everyone else. Nothing is deleted, and you can restore it from Admin → Removed.</Text>
            </PaneFade></HeightGlide>
          </View>

          <Button label={busy ? 'Taking it down…' : `Take down this ${word}`} variant="danger" loading={busy} disabled={!ready} onPress={ask} full />
        </>
      )}
    </Screen>
  );
}

const styleDefinitions = StyleSheet.create({
  target: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.lg },
  noFace: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  thumb: { width: 44, height: 55, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  kind: { ...typography.smallStrong, color: colors.textMuted },
  words: { ...typography.body, color: colors.text },
  heading: { ...typography.heading, color: colors.text, marginBottom: spacing.sm },
  list: { gap: 4, marginBottom: spacing.lg },
  // Dec 22 polish: the radio sits 12pt from its words, the house gap between a mark and the words beside it (was an off-scale 14).
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent' },
  // Over the row's own clear edge, so the ring lies exactly on it.
  rowOn: { top: -1, left: -1, right: -1, bottom: -1, borderRadius: radius.md, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.surface },
  rowPressed: { backgroundColor: colors.surfaceAlt },
  label: { ...typography.bodyStrong, color: colors.text },
  muted: { ...typography.small, color: colors.textMuted },
  body: { ...typography.small, color: colors.text, lineHeight: 20 },
  quote: { ...typography.smallStrong, color: colors.text },
  noteBox: { paddingBottom: spacing.md },
  // Dec 22 polish: the bell sits in the radios' column and its words start on the reasons' left edge, so the
  // page reads as one column instead of two indents 12pt apart.
  what: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingHorizontal: spacing.md, marginTop: spacing.sm, marginBottom: spacing.xl },
  whatIcon: { width: 22, textAlign: 'center', marginTop: 1 },
  already: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
