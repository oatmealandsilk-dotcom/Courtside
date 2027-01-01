import { HoldFace } from '@/components/HoldFace';
import { PRESS_DIM, PRESS_SHRINK } from '@/theme/press';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { Press } from '@/components/Press';
import { PlayerName } from '@/components/PlayerName';
import { StreakFlame } from '@/components/StreakFlame';
import { shownStreak, streakWords } from '@/features/practice/streakFlame';
import React, { useEffect, useRef, useState } from 'react';
import { isDesktopBrowser } from '@/lib/browserDevice';
import { cancelReply, confirm, confirmDelete, confirmReport } from '@/lib/confirm';
import { RemovedNote } from '@/features/moderation/RemovedNote';
import { afterReport } from '@/features/moderation/reportThanks';
import * as haptics from '@/lib/haptics';
import { MentionSuggestions } from '@/components/MentionSuggestions';
import { useMentionDraft } from '@/features/mentions/useMentionDraft';
import { openJoinSheet } from '@/features/guest/joinAsk';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { VoteControls } from '@/components/VoteControls';
import { TOPIC_META } from '@/components/QuestionCard';
import { Avatar, Button, Card, Chip, EmptyState, Field, Screen } from '@/components/ui';
import { Fold } from '@/components/ui/Fold';
import { JumpFlash, useJumpTarget } from '@/components/JumpTo';
import { relativeTime } from '@/lib/format';
import { RichText } from '@/components/RichText';
import { AttachButton, GifButton, AttachedPreview, ReplyMediaView, type ReplyAttachment } from '@/components/ReplyMedia';
import { fromKey } from '@/lib/fromKey';
import { dropWords, keepWords, wordsFor } from '@/lib/keptWords';
import { useRevealOnFocus } from '@/lib/keyboardScroll';
import { useApp } from '@/store/AppContext';
import { byId } from '@/store/byId';
import type { Answer } from '@/data/types';
import { listedAnswers } from '@/features/hiddenWords/hiddenWords';
import { colors, font, radius, spacing, typography } from '@/theme';
import { TextScale } from '@/theme/textScale';
import { corner } from '@/theme/look';
import { OfficialCheck } from '@/components/OfficialCheck';
import { WebHitLayer } from '@/components/WebHitLayer';
import { openPlayer } from '@/features/navigation/openPlayer';

/** A reply's Reply (36pt tall) to 44pt: up and down only, its neighbours in the row sit close beside it. */
const REPLY_SLOP = { top: 4, bottom: 4 } as const;

export function ThreadReplies({questionId, preview = false}:{questionId:string; preview?:boolean}) {
  const {questions,answers,currentUserId,actions}=useApp();
  const question=questions.find(q=>q.id===questionId);
  // Never one hidden by the asker's Hidden words (migration 117), unless it is yours, nor a reply under one: the thread page lists those for the asker.
  const thread=listedAnswers(answers,questionId,currentUserId).sort((a,b)=>b.votes-a.votes);
  return <View>{thread.filter(a=>!a.parentAnswerId||!thread.some(p=>p.id===a.parentAnswerId)).map(a=><ThreadReply key={a.id} answer={a} thread={thread} askerId={question?.authorId} preview={preview} closed={!!question?.removed}/>)}</View>;
}
export function ThreadReply({ answer, thread, askerId, depth = 0, preview = false, closed = false }: {
  answer: Answer; thread: Answer[]; /** Who started the thread: their replies carry OP, Reddit's mark. */ askerId?: string; depth?: number; preview?:boolean;
  /** The thread was taken down (migration 108): nobody can reply anywhere in it, so no Reply buttons. */ closed?: boolean;
}) {
  const styles = useThemedStyles(styleDefinitions);
  const { users, currentUserId, currentUser, actions, isGuest } = useApp();
  const [replying, setReplying] = useState(false);
  // Words that came back get a box of their own, built new: the one they were sent from may still be folding shut.
  const [cameBack, setCameBack] = useState(0);
  const [draft, setDraft] = useState('');
  const [media, setMedia] = useState<ReplyAttachment | null>(null);
  const canSend = !!draft.trim() || !!media;
  // What is in the reply box now, for words sent and then refused (see post).
  const latest = useRef({ draft, media });
  latest.current = { draft, media };
  // Where words that failed once this page had been left wait for Reply to be tapped again (keptWords).
  // Words still being written as it is left wait there too, as in a comment's box (sweep Dec 30).
  const here = useRef(true);
  const kept = `reply:${answer.id}`;
  // (Only once it had some: opened and left empty, it lets nothing go that had come back meanwhile. They are kept for whoever wrote them.)
  const box = useRef({ written: false, writer: currentUserId });
  if (replying && draft.trim() && !box.current.written) box.current = { written: true, writer: currentUserId };
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      if (!box.current.written) return;
      dropWords(kept);
      keepWords(box.current.writer, kept, { text: latest.current.draft });
    };
  }, [kept]);
  const post = () => {
    if (!canSend) return;
    // A guest keeps their words: join first (guest mode), nothing is cleared.
    if (isGuest) { openJoinSheet('reply', { who: byId(users).get(answer.authorId)?.name }); return; }
    const text = draft.trim();
    const attached = media;
    dropWords(kept);
    // Refused for its words (migration 117): the toast says why, and the reply
    // box opens again with what you wrote (and its photo or clip), unless you
    // have started another reply here since.
    void actions.addAnswer(answer.questionId, text, answer.id, attached ?? undefined).then((result) => {
      if (result && !here.current) { keepWords(currentUserId, kept, { text }); return; }
      // Not saved at all ('failed', offline say) gets the words back the same way.
      if (!result || latest.current.draft.trim() || latest.current.media) return;
      setDraft(text);
      setMedia(attached);
      setCameBack((n) => n + 1);
      setReplying(true);
    });
    setDraft('');
    setMedia(null);
    setReplying(false);
  };
  const [collapsed, setCollapsed] = useState(false);
  // Folded all the way shut (not just folding): only then does the rail from the avatar go.
  const [folded, setFolded] = useState(false);
  const reveal = useRevealOnFocus();
  const lineRef = useRef<TextInput>(null);
  // The whole reply box (words, attach, Cancel, Send) is what is brought into view, so Send never sits under the tab bar.
  const boxRef = useRef<View>(null);
  // A browser focuses the box as it first appears, before its onFocus is listened to, so the web brings it into view here.
  useEffect(() => { if (replying && Platform.OS === 'web') reveal(boxRef.current); }, [replying]);
  const responder = byId(users).get(answer.authorId);
  // The reply a thread was opened at (a reported one, from Reports): it is scrolled to and lights up for a moment.
  const mark = useJumpTarget(answer.id);
  const streak = shownStreak(responder, currentUserId);
  const tag = useMentionDraft(draft, setDraft, lineRef);
  // Hold your own reply to delete it, as on Instagram; hold someone else's to report it (Oct 5).
  const mine = !preview && answer.authorId === currentUserId;
  const theirs = !preview && !!currentUserId && answer.authorId !== currentUserId;
  const askDelete = mine ? () => { haptics.tap(); confirmDelete(() => actions.deleteAnswer(answer.id), 'this reply'); }
    : theirs ? () => {
      haptics.tap();
      confirmReport('reply', () => {
        afterReport(actions.reportUser(answer.authorId, `answer:${answer.id}`), responder, actions);
      });
    } : undefined;
  // An admin's hold takes it down (or puts it back), with Delete still there on their own reply (migration 108).
  const askModerate = !preview && currentUser?.isAdmin ? () => {
    haptics.tap();
    const deleteToo = mine ? { also: { label: 'Delete it instead', destructive: true, onPress: () => actions.deleteAnswer(answer.id) } } : {};
    if (answer.removed) {
      confirm({ title: 'Restore this reply?', message: 'Everyone who could see it before sees it again.', confirmLabel: 'Restore', onConfirm: () => { void actions.restoreContent('answer', answer.id); }, ...deleteToo });
    } else {
      // Someone else's: straight to the page that asks which rule it breaks (it asks once more before anything happens).
      // Your own: asked first, as Delete is the likelier wish.
      if (mine) confirm({ title: 'Take down this reply?', message: 'Choose which of CourtSide’s rules it breaks on the next page.', confirmLabel: 'Choose a reason', destructive: true, onConfirm: () => router.push({ pathname: '/take-down', params: { kind: 'answer', id: answer.id } }), ...deleteToo });
      else router.push({ pathname: '/take-down', params: { kind: 'answer', id: answer.id } });
    }
  } : undefined;
  const hold = askModerate ?? askDelete;
  // A keyboard on the website cannot hold: its Enter asks what a hold does.
  const byKey = Platform.OS === 'web' && hold ? (e: GestureResponderEvent) => { if (fromKey(e)) hold(); } : undefined;
  const children = thread.filter(child => child.parentAnswerId === answer.id)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  // Folded away, Reddit-style: how many replies sit under it (all levels), shown beside the ⊕ that opens it again.
  const hiddenCount = (id: string): number => thread.filter(a => a.parentAnswerId === id).reduce((n, a) => n + 1 + hiddenCount(a.id), 0);
  const name = responder?.name ?? 'player';
  const expand = () => { setCollapsed(false); setFolded(false); };
  return <View>
    <View style={styles.answerCard} ref={mark?.ref} onLayout={mark?.onLayout} collapsable={mark ? false : undefined}>
      {mark ? <JumpFlash lit={mark.lit} inset={8} /> : null}
      {!folded && children.length > 0 && <View pointerEvents="none" style={styles.avatarRail}/>}
      {/* Folded: a tap anywhere on its top line opens it again. Open: the top line no longer folds it (too easy to hit
          by mistake, with nothing on screen to bring it back), only the ⊖ under it does. */}
      <Press accessibilityRole={collapsed ? 'button' : undefined} accessibilityLabel={collapsed ? `Expand reply by ${name}${streakWords(streak)}` : undefined}
        accessibilityState={collapsed ? { expanded: false } : undefined}
        // Open, a click does nothing here: no stop for the website's Tab key, unless there is no text under it to ask from.
        tabIndex={collapsed || (byKey && !answer.body) ? undefined : -1}
        onPress={collapsed ? expand : byKey} onLongPress={hold} style={styles.answerHead}>
        {/* The picture opens their profile, as the name beside it does (and a comment's picture): open, that is; folded,
            a tap on it opens the reply like the rest of its top line. Held, it shows big (Dec 30); the rest of the line, held, deletes or reports. */}
        <HoldFace accessibilityRole={collapsed ? undefined : 'link'} accessibilityLabel={!collapsed && responder ? `Open ${responder.name}'s profile` : undefined}
          disabled={collapsed || !responder} onPress={() => { if (responder) openPlayer(responder.id, currentUserId); }}>
          <Avatar name={responder?.name ?? '?'} seed={responder?.avatarSeed ?? answer.authorId} uri={responder?.avatarUrl} size={30}/>
        </HoldFace>
        <PlayerName userId={responder?.id} style={styles.answerName}>{responder?.name ?? 'Unknown'}</PlayerName><OfficialCheck userId={responder?.id} size={12} style={styles.flame} />
        <StreakFlame days={streak} size="small" style={styles.flame} />
        <Text maxFontSizeMultiplier={TextScale.CARD} numberOfLines={1} style={styles.time}>{relativeTime(answer.createdAt)}</Text>
        {askerId && answer.authorId === askerId ? <View style={styles.op}><Text maxFontSizeMultiplier={TextScale.BODY} style={styles.opText}>OP</Text></View> : null}
        {answer.fromCoach && <Ionicons name="shield-checkmark" size={14} color={colors.brand}/>}
        {collapsed ? <Press accessibilityRole="button" accessibilityLabel={`Expand reply by ${name}`} onPress={expand} hitSlop={12} style={styles.expand}>
          <Ionicons name="add-circle-outline" size={20} color={colors.textMuted}/>
          {hiddenCount(answer.id) > 0 ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.time}>+{hiddenCount(answer.id)}</Text> : null}
        </Press> : null}
      </Press>
      {/* (-) folds the reply and everything under it shut with a smooth height change, and (+) unfolds
          it again, instead of snapping (Oct 22 sweep, item 9). */}
      <Fold open={!collapsed} gap={12} onClosed={() => setFolded(true)}><View style={styles.answerBodyFold}>
        {answer.body ? (hold
          ? <Pressable tabIndex={byKey ? undefined : -1} accessibilityHint={askModerate ? (answer.removed ? 'Hold to restore it' : 'Hold to take it down') : mine ? 'Hold to delete' : 'Hold to report'} onPress={byKey} onLongPress={hold} delayLongPress={350}><RichText style={styles.replyBody}>{answer.body}</RichText></Pressable>
          : <RichText style={styles.replyBody}>{answer.body}</RichText>) : null}
        {answer.media ? <View style={{ paddingLeft: 42 }}><ReplyMediaView media={answer.media} onLongPress={hold} /></View> : null}
        {/* Taken down by an admin: only its author and admins get it, and see why. */}
        {answer.removed ? <View style={{ paddingLeft: 42 }}><RemovedNote removed={answer.removed} quiet item={{ kind: 'answer', id: answer.id, authorId: answer.authorId }} /></View> : null}
        {!preview && <View style={styles.replyActions}>
          <Press accessibilityRole="button" accessibilityLabel={`Collapse reply by ${name}`} onPress={()=>{ setCollapsed(true); setReplying(false); }} hitSlop={8} style={styles.collapse}>{children.length > 0 ? <View pointerEvents="none" style={styles.collapseMask}/> : null}<Ionicons name="remove-circle-outline" size={20} color={colors.textMuted}/></Press>
          <VoteControls item={answer} userId={currentUserId} onVote={direction => actions.voteAnswer(answer.id, direction)}/>
          {answer.removed || closed ? null : <Press reach={false} accessibilityRole="button" accessibilityLabel={`Reply to ${responder?.name ?? 'player'}`} hitSlop={REPLY_SLOP} onPress={() => { if (isGuest) { openJoinSheet('reply', { who: byId(users).get(answer.authorId)?.name }); return; } if (!canSend) setDraft((now) => wordsFor(currentUserId, kept)?.text ?? now); setReplying(true); }} style={styles.replyButton}>
            <WebHitLayer slop={REPLY_SLOP} />
            <Ionicons name="chatbubble-outline" size={16} color={colors.textMuted}/><Text maxFontSizeMultiplier={TextScale.CARD} style={styles.time}>Reply</Text>
          </Press>}
        </View>}
        {/* The reply box unfolds under its reply and folds away on Cancel or Send (Oct 22 sweep, item 9). */}
        <Fold key={cameBack} appear={cameBack > 0} open={replying && !closed && !answer.removed} gap={12}><View ref={boxRef} style={styles.inlineComposer}>
          <MentionSuggestions candidates={tag.rows} onPick={tag.pick} maxHeight={176} />
          <View style={styles.composer}>
            <TextInput maxFontSizeMultiplier={TextScale.BODY} ref={lineRef} autoFocus keyboardType={Platform.OS === 'ios' ? 'twitter' : undefined} onFocus={() => reveal(boxRef.current ?? lineRef.current)} accessibilityLabel={`Reply to ${responder?.name ?? 'player'}`} placeholder={`Reply to ${responder?.name?.split(' ')[0] ?? 'this'}… (@ to tag)`} placeholderTextColor={colors.textFaint} multiline maxLength={10000} value={draft} onChangeText={setDraft} onSelectionChange={tag.onSelectionChange} style={styles.replyInput}
              // Enter sends on a computer (a phone's return is a new line, in its browser too); the web toolkit needs blurOnSubmit to do that in a multiline box.
              blurOnSubmit={isDesktopBrowser() ? true : undefined}
              onSubmitEditing={isDesktopBrowser() ? post : undefined}/>
            {media ? <AttachedPreview media={media} onRemove={() => setMedia(null)} /> : null}
            <View style={styles.inlineActions}>
              <AttachButton onPick={setMedia} />
              <GifButton onPick={setMedia} />
              <View style={{ flex: 1 }} />
              <Pressable accessibilityRole="button" onPress={() => cancelReply(canSend, () => { setReplying(false); setDraft(''); setMedia(null); dropWords(kept); })} hitSlop={8} style={({ pressed }) => pressed && { opacity: PRESS_DIM }}><Text maxFontSizeMultiplier={TextScale.TITLE} style={styles.cancel}>Cancel</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Post reply" disabled={!canSend} onPress={post} hitSlop={5} style={({ pressed }) => [styles.send, !canSend && styles.sendOff, pressed && { transform: [{ scale: PRESS_SHRINK }] }]}><Ionicons name="arrow-up" size={18} color={canSend ? colors.brandInk : colors.textFaint} /></Pressable>
            </View>
          </View>
        </View></Fold>
      </View></Fold>
    </View>
    <Fold open={!collapsed}>{children.map((child, index) => (
      <View key={child.id} style={styles.nested}>
        {/* The parent rail passes earlier siblings and their descendants,
            ending at the last child's elbow, never at a grandchild. */}
        <View pointerEvents="none" style={[styles.rail, index === children.length - 1 ? {height:16} : {bottom:0}]} />
        <View pointerEvents="none" style={styles.elbow}/>
        <ThreadReply answer={child} thread={thread} askerId={askerId} depth={depth + 1} preview={preview} closed={closed}/>
      </View>
    ))}</Fold>
  </View>;
}

const styleDefinitions = StyleSheet.create({
  questionCard: { gap: spacing.md, borderWidth: 0, borderRadius: 0, backgroundColor: colors.bg, paddingHorizontal: 0, paddingBottom: 24, borderBottomWidth: 1, borderBottomColor: colors.border },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  // A long name gives way to it: "Dec 28" never breaks in two.
  time: { ...typography.small, color: colors.textFaint, flexShrink: 0 },
  op: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: colors.brandDim },
  opText: { fontSize: 10, ...font('700'), letterSpacing: 0.4, color: colors.brand },
  title: { ...typography.title, color: colors.text, lineHeight: 28 },
  body: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  voteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  voteButton: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voteCount: { ...typography.bodyStrong, color: colors.text, minWidth: 24, textAlign: 'center' },
  section: { gap: spacing.md, paddingTop: spacing.xl },
  sectionTitle: { ...typography.heading, color: colors.text },
  answerCard: { gap: 12, paddingVertical: 16 },
  nested: { marginLeft: 15, paddingLeft: 20 },
  rail: {position:'absolute',left:0,top:0,width:1.5,backgroundColor:colors.borderStrong},
  elbow: {position:'absolute',left:0,top:16,width:20,height:15,borderLeftWidth:1.5,borderBottomWidth:1.5,borderColor:colors.borderStrong,borderBottomLeftRadius:12},
  avatarRail: {position:'absolute',left:15,top:46,bottom:0,width:1.5,backgroundColor:colors.borderStrong},
  collapse: {position:'absolute',left:5,width:20,height:28,justifyContent:'center'},
  // Breaks the rail around the ⊖ as before (the full 28-point span), and only when a rail runs behind
  // it, but no wider than the rail: a whole square in the page colour behind the icon showed as a box
  // over the page's soft top tint (and in Night).
  collapseMask: {position:'absolute',left:8.5,top:0,width:3,height:28,backgroundColor:colors.bg},
  replyBody: { fontSize: 15, lineHeight: 23, color: colors.text, paddingLeft: 42 },
  inlineComposer: { gap: 8, paddingLeft: 42 },
  // The reply's words, media and buttons: the card's own spacing, inside the fold.
  answerBodyFold: { gap: 12 },
  // The same soft rounded box as the thread's own reply box.
  composer: { gap: 6, paddingTop: 12, paddingBottom: 8, paddingHorizontal: 14, borderRadius: corner(20), backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  // No browser focus ring either: the cursor is the only sign the box is live.
  replyInput: { minHeight: 40, paddingVertical: 0, color: colors.text, fontSize: 16, lineHeight: 22, textAlignVertical: 'top', ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  inlineActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 16 },
  cancel: { ...typography.smallStrong, color: colors.textMuted },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand },
  sendOff: { backgroundColor: colors.border },
  replyActions: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap',paddingLeft:42 },
  replyButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  acceptedRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  // Lined up with the reply's text under the name, not the avatar.
  acceptedText: { ...typography.caption, color: colors.court, paddingLeft: 42 },
  answerHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // The ⊕ on a folded reply, at the end of its top line.
  expand: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  answerMeta: { flex: 1, gap: 2 },
  answerNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  answerName: { ...typography.smallStrong, color: colors.text },
  // Close after the name, as on a comment.
  flame: { marginLeft: -spacing.sm },
  coachTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.brand,
    borderRadius: radius.sm,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  coachTagText: { ...typography.caption, fontSize: 9, color: colors.brandInk },
  answerBody: { ...typography.body, color: colors.text, lineHeight: 24, marginLeft: 16, paddingLeft: 29, borderLeftWidth: 1, borderLeftColor: colors.border },
});
