import { PRESS_DIM } from '@/theme/press';
import { Press } from '@/components/Press';
import { plainList } from '@/components/plain/settingsCard';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Avatar, Button, EmptyState, Screen } from '@/components/ui';
import { FaceLink } from '@/components/FaceLink';
import { Fold, FoldList } from '@/components/ui/Fold';
import { WebHitLayer } from '@/components/WebHitLayer';
import { CourtSpinner } from '@/components/CourtSpinner';
import { MenuSheet } from '@/components/MenuSheet';
import { Tappable } from '@/components/Tappable';
import { TileCover } from '@/components/TileCover';
import type { FeedGroupCard } from '@/data/types';
import { INVITE_FULL, inviterName, toastForJoin } from '@/features/groups/GroupInvitesSection';
import { GroupCover } from '@/features/groups/GroupCover';
import { ChatSheet } from '@/features/messages/ChatSheet';
import { isMuted } from '@/features/messages/groupRules';
import { MUTE_CHOICES, muteUntil } from '@/features/messages/mute';
import { PracticeCard } from '@/features/teamPractice/PracticeCard';
import { PracticeRow } from '@/features/teamPractice/PracticeRow';
import { useTeamPractices } from '@/features/teamPractice/useTeamPractices';
import { sortPractices } from '@/features/teamPractice/words';
import { NextHit } from '@/features/hits/NextHit';
import { hitEnds, nextGroupHit, nextHitIn } from '@/features/hits/nextHit';
import { usePassed } from '@/features/hits/useWhen';
import { canSeeHitAt } from '@/features/hits/visible';
import { hoursWords, sum } from '@/features/practiceGroup/hours';
import { weekLine } from '@/features/practiceGroup/practiceGroup';
import { pictureOf, useMemories } from '@/features/practiceGroup/useMemories';
import { GroupTile } from '@/features/groups/GroupTile';
import { groupFailed } from '@/features/groups/groupFailed';
import { openGroupFeed } from '@/features/groups/openGroupFeed';
import { reportGroup } from '@/features/groups/reportGroup';
import { confirm, confirmAfterMenu } from '@/lib/confirm';
import { PICTURE_BUTTON } from '@/lib/spoken';
import { PaneFade } from '@/components/PickEase';
import { tileCropLayer } from '@/lib/crop';
import { goBack, useStillInFront } from '@/lib/goBack';
import { useGoes } from '@/lib/useGoes';
import { routeId } from '@/lib/routeId';
import { isSupabaseConfigured } from '@/lib/supabase';
import { show as showToast } from '@/lib/toast';
import { wayOn } from '@/lib/wayOn';
import { publicRoute } from '@/features/share/publicRoute';
import { ageUnknown, notKnownAdult } from '@/features/players/age';
import { useApp } from '@/store/AppContext';
import { MAX_GROUPS } from '@/store/feedGroups';
import { colors, font, radius, spacing, typography, buttonShape } from '@/theme';
import { useThemedStyles } from '@/theme/ThemeProvider';
import { InkButton, PLAIN_ABOVE, PLAIN_BELOW, PLAIN_MEASURE, PlainActions, TextAction, plainText } from '@/components/plain/Plain';
import { noBoxes } from '@/features/noBoxes/noBoxes';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { TextScale } from '@/theme/textScale';
import { useGroupHours, usePracticeGroup } from '@/features/practiceGroup/usePracticeGroup';
import { shownName } from '@/features/people/shownName';

/**
 * No boxes (features/noBoxes): the group's head as a profile's is (its picture at the left, the name
 * and its facts beside it), Join as one ink button sized to its word.
 */
const PLAIN = noBoxes(27);
/** A 30pt pill's reach: 44pt tall, a little sideways (as in Find groups). */
const PILL_SLOP = { top: 7, bottom: 7, left: 6, right: 6 } as const;
/** The app's ease-out for things settling into place (Fold's curve). */
const SETTLE = Easing.bezier(0.22, 0.61, 0.36, 1);

/*
 * One group's page, and where its invite link (/g/<id>) lands, in the app or
 * a browser. Someone not in it sees its name and a Join (or Ask to join)
 * button. A member sees what the group is doing (Dec 28, groups first): its
 * picture with its streak, Chat / Set up a hit / Invite, the next hit, its
 * photos and clips, then who is in it. Chat joins the group's own chat
 * (migration 273); nobody is in it until they tap. Invite opens a sheet
 * (group-invite): the link, and people you follow to send it to in a chat.
 * Everything else is behind the "…" in the header: Edit and Remove someone
 * for its admin, mute, leave, and Report (App Review 1.2) for anyone else.
 * Someone invited to it (migration 181; a notification or a phone alert
 * opens here) sees who invited them, with Join / Not now in place of Join.
 */

function GroupPage() {
  const styles = useThemedStyles(styleDefinitions);
  const id = routeId(useLocalSearchParams<{ id: string }>().id);
  const { feedGroups, feedGroupsOn, feedGroupsAsked, feedGroupInvites, users, currentUser, currentUserId, conversations, messages, hitRequests, followingIds, blockedIds, mutedIds, remoteLoaded, seeing, actions } = useApp();
  // Its week and streak (features/practiceGroup), once the database has them.
  const practice = usePracticeGroup();
  const readHours = useGroupHours();
  // Practices its coach set (migration 289), once the database has them.
  const { practices } = useTeamPractices();
  const team = sortPractices(practices, id);
  const whole = useGoes(1, Platform.OS === 'web') > 0;
  const { memories } = useMemories(id);
  const [muting, setMuting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  // While leaving, keep the member page as it was until we slide back
  // (the group drops out of feedGroups before the server answers).
  const [leaving, setLeaving] = useState<typeof feedGroups[number] | null>(null);
  const group = feedGroups.find((g) => g.id === id) ?? leaving ?? undefined;
  const invite = group ? undefined : feedGroupInvites.find((i) => i.groupId === id);
  const inviter = invite ? users.find((u) => u.id === invite.inviterId) : undefined;
  const inviteFull = !!invite && feedGroups.length >= MAX_GROUPS;
  const [card, setCard] = useState<FeedGroupCard | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // No boxes: a visitor's page is placed as PlainPage places one (its top a third of the way down the free height).
  // The space above is measured as it is drawn, so on Join it folds away from exactly that height while the
  // member's page unfolds under the head: the head glides up, rather than the page cutting to a new layout.
  const still = useReducedMotion();
  const above = useSharedValue(0);
  // How much of it is left: 1, then 0 over the fold. Held within 0..1, since a browser's first frame of a timing can
  // land a moment before its start and read the curve just outside it (the head would dip before it rises).
  const keep = useSharedValue(1);
  const aboveFold = useAnimatedStyle(() => ({ height: above.value * Math.min(1, Math.max(0, keep.value)) }));
  const narrow = useWindowDimensions().width < 375;
  const joined = !!group;
  useEffect(() => {
    if (PLAIN && joined) keep.value = withTiming(0, { duration: still ? 0 : 240, easing: SETTLE });
  }, [joined]); // eslint-disable-line react-hooks/exhaustive-deps
  // The space's own height. A browser measures a box as drawn, so while the page slides in (a scale on it) the box
  // reads a few points taller than it is; its laid-out height is read instead, or the fold would start with a jump.
  const measureAbove = (e: LayoutChangeEvent) => {
    const node = (e.nativeEvent as { target?: unknown }).target;
    const laid = Platform.OS === 'web' && node instanceof HTMLElement ? parseFloat(getComputedStyle(node).height) : NaN;
    above.value = Number.isFinite(laid) ? laid : e.nativeEvent.layout.height;
  };

  // Asked once signed in (a link opened cold signs in first), after your own groups are read.
  // A request that didn't go through (no connection) is not "no such group": it says so, with Try again.
  const [cardFailed, setCardFailed] = useState(false);
  const readCard = useCallback(async () => {
    if (!id || !currentUserId) return;
    try { setCard(await actions.feedGroupCard(id)); setCardFailed(false); } catch { setCardFailed(true); }
  }, [id, currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [groupsRead, setGroupsRead] = useState(false);
  useEffect(() => { if (currentUserId) void actions.loadFeedGroups().finally(() => setGroupsRead(true)); }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Someone else's group, as your own read a moment ago say: its card is asked for beside them, not after them.
  const known = feedGroupsOn === true;
  useEffect(() => { if (!group && (groupsRead || known)) void readCard(); }, [!group, groupsRead || known, readCard]); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = new Map(users.map((u) => [u.id, u]));
  // Never put in the group's chat by joining the group: they tap Join chat themselves.
  const teen = !!currentUser && notKnownAdult(currentUser);
  const admin = !!group?.members.some((m) => m.id === currentUserId && m.admin);
  const waiting = feedGroupsAsked.some((a) => a.id === id);
  // With nobody left in it there is no one to answer an ask made before they went: the button asks again, in one tap, and the
  // server lets the first one in (it said "Asked to join · Cancel" for good, sweep Dec 29). A server that only keeps the ask
  // says so (`askedEmpty`), and Cancel is back.
  const empty = card?.memberCount === 0;
  const [askedEmpty, setAskedEmpty] = useState(false);
  const asked = (waiting || !!card?.requested) && (!empty || askedEmpty);
  // Answered meanwhile (a yes puts you in, a no takes the ask away): the words about waiting go, and the card is read again.
  const wasWaiting = useRef(waiting);
  useEffect(() => {
    const was = wasWaiting.current;
    wasWaiting.current = waiting;
    if (!was || waiting) return;
    setNote(null);
    if (!group) void readCard();
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (run: () => Promise<unknown>, after?: string) => {
    setBusy(true); setNote(null);
    try { await run(); if (after) setNote(after); } catch (e) { setNote(e instanceof Error ? e.message : 'That didn’t go through.'); } finally { setBusy(false); }
  };
  // The group's own chat, once you have joined it, and what is planned.
  const chat = conversations.find((c) => c.feedGroupId === id);
  // Said only once your chats are read: before that it isn't known, and "Chat" opens or joins it either way.
  const outOfChat = !chat && (teen || remoteLoaded || !isSupabaseConfigured);
  const nextHit = group ? nextGroupHit(
    group,
    chat ? nextHitIn(chat, messages.filter((m) => m.conversationId === chat.id && !blockedIds.includes(m.senderId)), hitRequests) : undefined,
    hitRequests,
    (h) => !blockedIds.includes(h.authorId) && !mutedIds.includes(h.authorId) && canSeeHitAt(h, { usersById: byId, followingIds, currentUserId, seeing }),
    currentUserId,
  ) : undefined;
  // (Looked for again as it ends, on a page left open.)
  usePassed(nextHit ? hitEnds(nextHit) : undefined);
  const openChat = async () => {
    if (chat) { router.push(`/messages/${chat.id}`); return; }
    if (chatBusy) return;
    setChatBusy(true); setNote(null);
    try { const chatId = await actions.openGroupChat(id, teen); router.push(`/messages/${chatId}`); } catch (e) { setNote(e instanceof Error ? e.message : 'That didn’t go through.'); } finally { setChatBusy(false); }
  };
  const setUpHit = () => router.push({ pathname: '/hit-request/new', params: { group: id, ...(chat ? { chat: chat.id } : null), ...((group?.members.length ?? 0) > 3 ? { format: 'doubles' } : null) } });
  const askedNow = (out: string) => {
    if (out !== 'requested') return;
    const words = (none: boolean) => (none ? 'Asked. Nobody is in this group right now to say yes.' : 'Asked. The admin will say yes or no.');
    const said = words(empty);
    setAskedEmpty(empty);
    setNote(said);
    // As the group is now: somebody can have come into an empty one since this page read it (sweep Dec 30).
    void actions.feedGroupCard(id).then((now) => {
      setCard(now);
      setAskedEmpty(now?.memberCount === 0);
      setNote((was) => (was === said ? words(now?.memberCount === 0) : was));
    }, () => undefined);
  };
  const join = () => {
    // One that asks first says so on the tap (joinFeedGroup), so nothing here waits for it; an open one is in once the server says so.
    if (!card?.ask) { void act(async () => askedNow(await actions.joinFeedGroup(id))); return; }
    setNote(null);
    void actions.joinFeedGroup(id, card).then(askedNow, (e: unknown) => setNote(e instanceof Error ? e.message : 'That didn’t go through.'));
  };
  // An admin's yes or no: the row goes on the tap, so nothing greys while it is sent, and the next one can be answered at once.
  // A yes to someone who has taken their ask back lets nobody in: said, or the row just went as if it had (sweep Dec 29).
  const answerAsk = (who: string, accept: boolean, first: string) => {
    setNote(null);
    void actions.answerFeedGroupRequest(id, who, accept).then((done) => {
      if (!done) showToast({ title: `${first === 'them' ? 'They aren’t' : `${first} isn’t`} asking to join anymore`, body: 'Nobody was let in.', icon: 'people-outline' });
    }, (e: unknown) => setNote(e instanceof Error ? e.message : 'That didn’t go through.'));
  };
  // Join or Not now on an invite: the same answer as in Groups and Notifications.
  const answerInvite = (accept: boolean) => act(async () => {
    const out = await actions.answerFeedGroupInvite(id, accept);
    if (!out.ok) throw new Error(out.error);
    if (out.outcome === 'requested') setNote('Sent to the admins. You were taken out of this group, so an admin lets you back in.');
    toastForJoin(out.outcome, invite?.name ?? card?.name ?? 'the group');
    // In: the page opens out once the group and its people are here. Otherwise, how it stands with you now.
    if (out.outcome === 'joined' || out.outcome === 'already') await actions.loadFeedGroups();
    else await readCard();
  });
  const inFront = useStillInFront();
  // The last one in it is told what becomes of the group: whoever joins an empty one first runs it. ("May": an older server
  // lets nobody into an ask-first one, and has nobody run an open one.)
  const last = group?.members.length === 1;
  const leave = () => confirmAfterMenu({
    title: `Leave ${group?.name ?? 'this group'}?`,
    message: (chat ? 'You leave its chat too. ' : '') + (last ? 'You’re the last one in it. ' : '')
      + (!group?.ask ? (last ? 'You can join again with the link, but whoever joins first may end up running it.' : 'You can join again with the link.')
        : last ? 'Whoever joins next with the link may end up running it, and you’d need their yes to come back.' : 'You’ll need the admin’s yes to come back.'),
    confirmLabel: 'Leave',
    destructive: true,
    onConfirm: async () => {
      setLeaving(group ?? null); setBusy(true); setNote(null);
      // Back only once you are really out. It didn't go through: the page stays and says so in a toast.
      // (Gone from this page meanwhile: the one you went to stays, sweep Dec 29.)
      try { await actions.leaveFeedGroup(id); if (inFront()) goBack('/groups'); else { setLeaving(null); setBusy(false); } } catch (e) {
        setLeaving(null); setBusy(false);
        groupFailed(e);
      }
    },
  });

  if (!group && card === undefined && cardFailed) {
    return (
      <Screen title="Group" compactTitle onBack={() => goBack('/groups')}>
        <EmptyState icon="cloud-offline-outline" title="This group didn’t load" body="Check your connection and try again." action={{ label: 'Try again', onPress: () => { setCardFailed(false); void readCard(); } }} />
      </Screen>
    );
  }
  if (!group && card === undefined) {
    return <Screen title="Group" compactTitle onBack={() => goBack('/groups')}><View style={styles.loading}><CourtSpinner size={28} /></View></Screen>;
  }
  if (!group && !card) {
    return (
      <Screen title="Group" compactTitle onBack={() => goBack('/groups')}>
        <EmptyState icon="people-outline" title="This group isn’t here" body="The link may be wrong, or the group is gone." action={wayOn.findGroups} />
      </Screen>
    );
  }

  const title = group?.name ?? card?.name ?? 'Group';
  const description = group ? group.description : card?.description;
  const count = group ? group.members.length : card?.memberCount ?? 0;
  const ask = group ? group.ask : !!card?.ask;

  const isPractice = !!practice && practice !== 'off' && practice.groupId === id;
  const hours = readHours && readHours !== 'off' && readHours.groupId === id && readHours.shown ? sum(readHours.weeks) : 0;
  // Its streak and its hours, once there is something to say.
  const together = [isPractice && practice.streak > 1 ? `${practice.streak} weeks in a row` : '', hours >= 60 ? `${hoursWords(hours - (hours % 60))} together` : ''].filter(Boolean).join(', ');
  const members = `${count} ${count === 1 ? 'member' : 'members'}`;
  // Everything that is not the group's life is here: edit, mute, leave, report (the same "…" sheet a profile has).
  // From inside, the report names the group's admin; from outside the server works out who runs it.
  const right = currentUserId ? (removing ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Done removing people" hitSlop={10} onPress={() => setRemoving(false)} style={({ pressed }) => [styles.edit, pressed && styles.pillPressed]}>
      <Text style={styles.editText}>Done</Text>
    </Pressable>
  ) : (
    <Tappable accessibilityLabel="More options" onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.more}>
      <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
    </Tappable>
  )) : undefined;
  const report = () => reportGroup(actions.reportUser, { id, name: title, description, ownerId: group?.members.find((m) => m.admin)?.id }, true);

  // No boxes, someone not in the group: the page states one thing, so it is placed, not stacked under the header.
  const visitor = PLAIN && !group;
  return (
    <Screen title="Group" compactTitle onBack={() => goBack('/groups')} right={right} fill={visitor}>
      {PLAIN ? (
        <Animated.View
          style={visitor ? styles.visitAbove : aboveFold}
          onLayout={visitor ? measureAbove : undefined}
        />
      ) : null}
      {/* Joined here: the visitor's head hands over to the group's cover softly, as the buttons under it unfold. */}
      <PaneFade of={group ? 'in' : 'out'}>
      {group ? (
        <>
          <GroupCover name={title} look={group.look} photo={group.look?.photoUrl ?? (memories[0] ? pictureOf(memories[0]) : undefined)} crop={group.look?.photoUrl ? undefined : memories[0]?.crop} line={together || `${members} · ${ask ? 'Ask to join' : 'Open'}`} />
          {description ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.coverAbout}>{description}</Text> : null}
        </>
      ) : PLAIN ? (
        // The group itself, as a profile opens (#26): its picture at the left, the name and its facts beside it,
        // what it is under them on the page's own edge. The same head before and after Join.
        <View style={styles.plainHead}>
          <View style={styles.plainHeadRow}>
            <GroupTile name={title} look={card?.look} size={narrow ? 64 : 72} picture />
            <View style={styles.plainHeadWords}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={TextScale.TITLE} style={styles.plainTitle} numberOfLines={2}>{title}</Text>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plainMeta}>{members} · {ask ? 'Ask to join' : 'Open'}</Text>
            </View>
          </View>
          {description ? <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.plainAbout}>{description}</Text> : null}
        </View>
      ) : (
      <View style={styles.head}>
        <GroupTile name={title} look={card?.look} size={88} />
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        {description ? <Text style={styles.about}>{description}</Text> : null}
        <Text style={styles.headMeta}>{members} · {ask ? 'Ask to join' : 'Open'}</Text>
      </View>
      )}
      </PaneFade>

      {/* Joined here: Feed / Post / Invite, the members and Leave unfold as the Join box folds away, rather
          than the whole lower page appearing at once (Oct 22 sweep, item 33). A member opening the page
          finds them simply there, as before. */}
      <Fold open={!!group}>
        <View style={styles.actions}>
          {([
            // Not in its chat (they left only that, or are a teen, who joins it themselves): the tap puts them in, so it says so.
            { label: outOfChat ? 'Join chat' : 'Chat', hint: outOfChat ? `Join ${title}’s chat` : `Open ${title}’s chat`, main: true, onPress: () => { void openChat(); } },
            { label: 'Set up a hit', hint: `Set up a hit with ${title}`, main: false, onPress: setUpHit },
            { label: 'Invite', hint: `Invite people to ${title}`, main: false, onPress: () => router.push({ pathname: '/group-invite', params: { id } }) },
          ]).map((a) => (
            <Pressable key={a.hint} accessibilityRole="button" accessibilityLabel={a.hint} accessibilityState={a.main ? { busy: chatBusy } : undefined} disabled={a.main && chatBusy} onPress={a.onPress} style={({ pressed }) => [styles.action, a.main && styles.actionMain, (pressed || (a.main && chatBusy)) && styles.pillPressed]}>
              <Text maxFontSizeMultiplier={TextScale.CHROME} numberOfLines={1} style={[styles.actionText, a.main && styles.actionTextMain]}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
        {/* Said before the first tap: who can read what they write there, and, for a teen, who can write to them. Joining
            that chat is a teen's own choice, and this line is what they choose on (migration 283's teen_ok), so it stays. */}
        {chat ? null : <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.chatFine}>{teen ? 'Everyone in this group, and anyone who joins later, can message you in its chat and read all of it.' : 'Anyone who joins this group can read all of its chat.'}</Text>}
      </Fold>
      {/* It folds away on the tiles' clock (a close runs 50 ms short of its duration: 290 → 240, the tiles' opening;
          the other way 190, their close), so what is under them moves once, one way: it went up, then back down
          (sweep Dec 15). */}
      <Fold open={!group} duration={group ? 290 : 190}>
      {PLAIN ? (
        // Who vouches for it and the answer: one group a step under the head, tight inside.
        <View>
          {invite && !asked ? (
            <>
              <View style={styles.visitInvited}>
                {/* The inviter's picture opens them (owner, Dec 19: "Anytime your click on someone's pfp it should take u to their profiel"). */}
                <FaceLink userId={invite.inviterId} name={inviter?.name}><Avatar name={inviter?.name ?? inviterName(invite, users)} seed={inviter?.avatarSeed ?? invite.inviterId} uri={inviter?.avatarUrl} size={28} /></FaceLink>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.invitedText}>{inviterName(invite, users)} invited you</Text>
              </View>
              {/* Join first, as in Groups and Notifications. In 3 groups already: Join dimmed and the cap said up front. */}
              <PlainActions align="start" style={styles.visitActions}>
                <InkButton label="Join" onPress={() => answerInvite(true)} loading={busy} disabled={busy || inviteFull} />
                <TextAction label="Not now" tone="muted" onPress={() => answerInvite(false)} disabled={busy} />
              </PlainActions>
              {inviteFull ? (
                <Press accessibilityRole="link" accessibilityLabel={`${INVITE_FULL} Manage your groups`} onPress={() => router.push('/groups' as never)}>
                  <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.visitFine}>{INVITE_FULL} <Text style={styles.manage}>Manage</Text></Text>
                </Press>
              ) : (
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.visitFine}>A group’s feed shows everything its members post. {teen ? '' : 'Joining puts you in its chat too. '}You can be in up to {MAX_GROUPS} groups.</Text>
              )}
            </>
          ) : (
            <>
              <PlainActions align="start" style={styles.visitActionsFirst}>
                {asked
                  ? <TextAction label="Asked to join · Cancel" onPress={() => act(async () => { await actions.leaveFeedGroup(id); await readCard(); })} disabled={busy} />
                  : <InkButton label={ask ? 'Ask to join' : 'Join group'} onPress={join} loading={busy} disabled={busy} />}
              </PlainActions>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.visitFine}>A group’s feed shows everything its members post. {teen ? '' : 'Joining puts you in its chat too. '}You can be in up to {MAX_GROUPS} groups.</Text>
            </>
          )}
        </View>
      ) : invite && !asked ? (
        <View style={styles.joinBox}>
          <View style={styles.invitedRow}>
            <FaceLink userId={invite.inviterId} name={inviter?.name}><Avatar name={inviter?.name ?? inviterName(invite, users)} seed={inviter?.avatarSeed ?? invite.inviterId} uri={inviter?.avatarUrl} size={28} /></FaceLink>
            <Text style={styles.invitedText}>{inviterName(invite, users)} invited you</Text>
          </View>
          {/* Join first, as in Groups and Notifications. In 3 groups already: Join dimmed and the cap said up front. */}
          <View style={styles.inviteButtons}>
            <View style={styles.fill}><Button label="Join" onPress={() => answerInvite(true)} loading={busy} disabled={busy || inviteFull} full /></View>
            <View style={styles.fill}><Button label="Not now" variant="secondary" onPress={() => answerInvite(false)} disabled={busy} full /></View>
          </View>
          {inviteFull ? (
            <Press accessibilityRole="link" accessibilityLabel={`${INVITE_FULL} Manage your groups`} onPress={() => router.push('/groups' as never)}>
              <Text style={styles.joinNote}>{INVITE_FULL} <Text style={styles.manage}>Manage</Text></Text>
            </Press>
          ) : (
            <Text style={styles.joinNote}>A group’s feed shows everything its members post. {teen ? '' : 'Joining puts you in its chat too. '}You can be in up to {MAX_GROUPS} groups.</Text>
          )}
        </View>
      ) : (
        <View style={styles.joinBox}>
          {asked
            ? <Button label="Asked to join · Cancel" variant="secondary" onPress={() => act(async () => { await actions.leaveFeedGroup(id); await readCard(); })} disabled={busy} full />
            : <Button label={ask ? 'Ask to join' : 'Join group'} onPress={join} loading={busy} disabled={busy} full />}
          <Text style={styles.joinNote}>A group’s feed shows everything its members post. {teen ? '' : 'Joining puts you in its chat too. '}You can be in up to {MAX_GROUPS} groups.</Text>
        </View>
      )}
      </Fold>
      {note ? <Text style={PLAIN ? styles.visitFine : styles.note} accessibilityLiveRegion="polite">{note}</Text> : null}

      {group && Array.isArray(practices) ? (team.next || team.after.length || team.unmarked.length ? (
        <>
          <View style={styles.sectionRow}>
            <Text accessibilityRole="header" style={styles.section}>Practice</Text>
            <Pressable accessibilityRole="link" accessibilityLabel={`See all of ${title}’s practices`} hitSlop={10} onPress={() => router.push({ pathname: '/team-practices', params: { group: id } })} style={({ pressed }) => pressed && styles.pillPressed}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionLink}>See all</Text>
            </Pressable>
          </View>
          {team.unmarked[0] ? <PracticeRow practice={team.unmarked[0]} line={false} roll /> : null}
          {team.next ? <PracticeCard practice={team.next} style={styles.practice} /> : team.after[0] ? <PracticeRow practice={team.after[0]} line={false} /> : null}
        </>
      ) : admin && currentUser && (!teen || ageUnknown(currentUser)) ? (
        // Only an adult who runs the group can set one (the server's rule).
        <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/schedule-practice', params: { group: id } })} style={({ pressed }) => [styles.weekRow, pressed && styles.personPressed]}>
          <View style={styles.words}>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>Schedule practice</Text>
            <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>For a coach: pick the days and see who’s coming</Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={colors.textFaint} />
        </Pressable>
      ) : null) : null}
      {group && nextHit ? (
        <>
          <Text accessibilityRole="header" style={styles.section}>Next hit</Text>
          <NextHit hit={nextHit} chatId={chat?.id} />
        </>
      ) : null}
      {/* On the website, what is further down comes just after the page is on screen (useGoes). */}
      {group && whole ? (
        <>
          <View style={styles.sectionRow}>
            <Text accessibilityRole="header" style={styles.section}>Photos and clips</Text>
            <Pressable accessibilityRole="link" accessibilityLabel={`Open ${title}’s feed`} hitSlop={10} onPress={() => openGroupFeed(id, { onTop: true })} style={({ pressed }) => pressed && styles.pillPressed}>
              <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.sectionLink}>See all posts</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.photosBleed} contentContainerStyle={styles.photos}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Post to ${title}`} onPress={() => router.push({ pathname: '/compose', params: { group: id } })} style={({ pressed }) => [styles.photo, styles.photoAdd, pressed && styles.pillPressed]}>
              <Ionicons name="add" size={26} color={colors.text} />
              <Text maxFontSizeMultiplier={TextScale.CHROME} style={styles.photoAddText}>Post</Text>
            </Pressable>
            {memories.slice(0, 12).map((p) => (
              <Pressable key={p.id} accessibilityRole={PICTURE_BUTTON} accessibilityLabel={`${p.videoUrl ? 'Clip' : 'Photo'} by ${byId.get(p.authorId)?.name ?? 'a player'}`} onPress={() => router.push({ pathname: '/group-memory', params: { group: id, id: p.id } })} style={({ pressed }) => [styles.photo, pressed && styles.pillPressed]}>
                <TileCover uri={pictureOf(p)} contentFit="cover" recyclingKey={p.id} transition={120} style={tileCropLayer(p, 104 / 130)} />
                {p.videoUrl ? <Ionicons name="play" size={16} color={colors.onMedia} style={styles.photoPlay} /> : null}
              </Pressable>
            ))}
          </ScrollView>
          {practice !== 'off' && practice !== undefined ? (
            <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/practice-group', params: { group: id } })} style={({ pressed }) => [styles.weekRow, pressed && styles.personPressed]}>
              <View style={styles.words}>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.name}>{isPractice ? 'This week' : 'Practice together'}</Text>
                <Text maxFontSizeMultiplier={TextScale.CARD} style={styles.meta}>{isPractice ? weekLine(practice, (who) => byId.get(who)?.name.split(' ')[0] ?? 'someone', currentUserId) : 'Make this your practice group and keep a streak'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={17} color={colors.textFaint} />
            </Pressable>
          ) : null}
        </>
      ) : null}

      {/* An answered request folds away and the rows under it glide up; the last one takes the block with it (sweep Dec 15). */}
      {whole ? <Fold open={!!group && admin && group.requests.length > 0}>
      {group ? (
        <>
          <Text style={styles.section}>Asking to join · {group.requests.length}</Text>
          <View style={styles.card}>
            <FoldList items={group.requests} keyOf={(who) => who} render={(who, i) => {
              const u = byId.get(who);
              const first = u?.name.split(' ')[0] ?? 'them';
              return (
                <View style={[styles.row, i > 0 && styles.line]}>
                  <Pressable accessibilityRole="link" accessibilityLabel={`Open ${u?.name ?? 'their'}'s profile`} onPress={() => router.push(`/user/${who}`)} style={({ pressed }) => [styles.person, pressed && styles.personPressed]}>
                    <Avatar name={u?.name ?? 'Player'} seed={u?.avatarSeed ?? who} uri={u?.avatarUrl} size={40} />
                    <View style={styles.words}>
                      {/* Their real name alone: the @handle is on their profile, a tap away (Dec 15). */}
                      <Text style={styles.name} numberOfLines={1}>{u ? shownName(u) : 'A player'}</Text>
                    </View>
                  </Pressable>
                  <View style={styles.rowEnd}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Decline ${first}`} hitSlop={PILL_SLOP} disabled={busy} onPress={() => answerAsk(who, false, first)} style={({ pressed }) => [styles.pill, pressed && styles.pillPressed, busy && styles.off]}>
                      <WebHitLayer slop={PILL_SLOP} />
                      <Text style={styles.pillText}>Decline</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Approve ${first}`} hitSlop={PILL_SLOP} disabled={busy} onPress={() => answerAsk(who, true, first)} style={({ pressed }) => [styles.pill, styles.pillYes, pressed && styles.pillPressed, busy && styles.off]}>
                      <WebHitLayer slop={PILL_SLOP} />
                      <Text style={[styles.pillText, styles.pillYesText]}>Approve</Text>
                    </Pressable>
                  </View>
                </View>
              );
            }} />
          </View>
        </>
      ) : null}
      </Fold> : null}

      {whole ? <Fold open={!!group}>
      {group ? (
        <>
          <Text accessibilityRole="header" style={styles.section}>Players · {group.members.length}</Text>
          <View style={styles.card}>
            {/* A member let in or taken out folds in or out; the rows under them glide (sweep Dec 15). */}
            <FoldList items={[...group.members].sort((a, b) => Number(b.id === currentUserId) - Number(a.id === currentUserId) || Number(b.admin) - Number(a.admin))} keyOf={(m) => m.id} render={(m, i) => {
              const u = byId.get(m.id);
              const you = m.id === currentUserId;
              return (
                <View style={[styles.row, i > 0 && styles.line]}>
                  <Pressable accessibilityRole="link" accessibilityLabel={you ? 'Open your profile' : `Open ${u?.name ?? 'their'}'s profile`} onPress={() => router.push(`/user/${m.id}`)} style={({ pressed }) => [styles.person, pressed && styles.personPressed]}>
                    <Avatar name={u?.name ?? 'Player'} seed={u?.avatarSeed ?? m.id} uri={u?.avatarUrl} size={40} />
                    <View style={styles.words}>
                      {/* Their real name alone: the @handle is on their profile, a tap away (Dec 15). */}
                      <Text style={styles.name} numberOfLines={1}>{you ? 'You' : u ? shownName(u) : 'A player'}</Text>
                      {u ? null : <Text style={styles.meta} numberOfLines={1}>Member</Text>}
                    </View>
                  </Pressable>
                  {m.admin || (removing && !you) ? (
                  <View style={styles.rowEnd}>
                  {m.admin ? <View style={styles.chip}><Text style={styles.chipText}>Admin</Text></View> : null}
                  {admin && removing && !you ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${u?.name ?? 'them'}`}
                      hitSlop={PILL_SLOP}
                      disabled={busy}
                      onPress={() => confirm({
                        title: `Remove ${u?.name.split(' ')[0] ?? 'them'}?`,
                        message: 'They stop seeing the group’s posts. They can ask to join again.',
                        confirmLabel: 'Remove',
                        destructive: true,
                        onConfirm: () => { void act(() => actions.removeFeedGroupMember(id, m.id)); },
                      })}
                      style={({ pressed }) => [styles.pill, pressed && styles.pillPressed, busy && styles.off]}
                    >
                      <WebHitLayer slop={PILL_SLOP} />
                      <Text style={styles.pillText}>Remove</Text>
                    </Pressable>
                  ) : null}
                  </View>
                  ) : null}
                </View>
              );
            }} />
          </View>

        </>
      ) : null}
      </Fold> : null}
      {visitor ? <View style={styles.visitBelow} /> : null}
      <MenuSheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={title} items={[
        ...(admin ? [{ icon: 'create-outline' as const, label: 'Edit group', onPress: () => router.push({ pathname: '/group-form', params: { id } }) }] : []),
        ...(admin && (group?.members.length ?? 0) > 1 ? [{ icon: 'person-remove-outline' as const, label: 'Remove someone', onPress: () => setRemoving(true) }] : []),
        ...(chat ? [isMuted(chat)
          ? { icon: 'notifications-outline' as const, label: 'Unmute the chat', onPress: () => actions.muteChat(chat.id, null) }
          : { icon: 'notifications-off-outline' as const, label: 'Mute the chat', onPress: () => { setTimeout(() => setMuting(true), 260); } }] : []),
        ...(group ? [{ icon: 'exit-outline' as const, label: 'Leave group', danger: true, onPress: leave }] : []),
        ...(admin ? [] : [{ icon: 'flag-outline' as const, label: 'Report group', danger: true, onPress: report }]),
      ]} />
      <ChatSheet visible={muting} title="Mute the chat" onClose={() => setMuting(false)} options={MUTE_CHOICES.map((c) => ({ key: c.key, label: c.label, onPress: () => { if (chat) actions.muteChat(chat.id, muteUntil(c.ms)); } }))} />
    </Screen>
  );
}

// An invite link opens here for anyone; signed out, a "Join CourtSide to join
// this group" card that names nothing, and the group opens after sign-up.
export default publicRoute('group', GroupPage);

const styleDefinitions = StyleSheet.create({
  loading: { paddingVertical: 60, alignItems: 'center' },
  // The group's face, name and line, the way a chat group's info page opens.
  head: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.lg, paddingBottom: spacing.xl, paddingHorizontal: spacing.md },
  title: { ...typography.title, color: colors.text, textAlign: 'center', marginTop: spacing.sm },
  about: { ...typography.body, color: colors.textMuted, textAlign: 'center', lineHeight: 21, maxWidth: 320 },
  headMeta: { ...typography.small, color: colors.textFaint, textAlign: 'center', marginTop: 2 },
  // Chat, Set up a hit, Invite: three buttons in a row, the chat the main one.
  actions: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.lg },
  action: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, minHeight: 44, paddingHorizontal: 6, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  actionMain: { backgroundColor: colors.text },
  actionText: { ...typography.bodyStrong, fontSize: 15, color: colors.text },
  actionTextMain: { color: colors.bg },
  chatFine: { ...typography.small, color: colors.textMuted, paddingTop: spacing.sm },
  coverAbout: { ...typography.body, lineHeight: 21, color: colors.textMuted, paddingTop: spacing.md },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  sectionLink: { ...typography.smallStrong, fontSize: 14, color: colors.textMuted },
  photosBleed: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  photos: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  photo: { width: 104, height: 130, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceAlt },
  photoAdd: { alignItems: 'center', justifyContent: 'center', gap: 2, width: 76 },
  photoAddText: { ...typography.smallStrong, color: colors.text },
  photoPlay: { position: 'absolute', right: 8, bottom: 8 },
  practice: { marginTop: spacing.sm },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, marginTop: spacing.lg },
  joinBox: { gap: spacing.sm },
  // No boxes: the group's head (picture, name, facts; what it is under them) tight, then a step (24) to who vouches
  // and the answer. A visitor's page has the space above and below it (PlainPage's 1:2); a member's starts at the top.
  visitAbove: PLAIN_ABOVE,
  visitBelow: PLAIN_BELOW,
  plainHead: { paddingTop: spacing.lg, paddingBottom: spacing.xl, maxWidth: PLAIN_MEASURE },
  plainHeadRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  plainHeadWords: { flex: 1, minWidth: 0 },
  plainTitle: { ...plainText.titleLg },
  plainMeta: { ...plainText.meta, marginTop: spacing.xs },
  plainAbout: { ...plainText.bodyLg, marginTop: spacing.md },
  visitInvited: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  visitActions: { marginTop: spacing.lg },
  visitActionsFirst: { marginTop: 0 },
  visitFine: { ...plainText.fine, marginTop: spacing.md, maxWidth: PLAIN_MEASURE },
  invitedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingBottom: spacing.xs },
  invitedText: { ...typography.bodyStrong, color: colors.text },
  inviteButtons: { flexDirection: 'row', gap: spacing.sm },
  fill: { flex: 1 },
  joinNote: { ...typography.small, color: colors.textMuted, textAlign: 'center', lineHeight: 19, paddingHorizontal: spacing.lg },
  manage: { ...typography.smallStrong, color: colors.brand },
  note: { ...typography.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
  section: { ...typography.bodyStrong, color: colors.text, paddingTop: spacing.xxl, paddingBottom: spacing.xs },
  // The grouped list of Settings: a shade off the page, rows on hairlines.
  card: plainList,
  // Too narrow for the name and the buttons side by side (a small phone, big text): the buttons wrap under it, at the
  // right, rather than squeezing the name out of sight; it keeps room for a few letters (sweep Dec 15). Wide enough
  // (any phone at its usual text size): one line, exactly as before.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, paddingVertical: 10, paddingHorizontal: spacing.lg, minHeight: 60 },
  rowEnd: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: 'auto' },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceAlt },
  off: { opacity: 0.5 },
  // The name keeps 80pt (a short name, or the start of one) beside its 40pt picture before the buttons wrap: under that
  // it was squeezed to nothing. At a phone's usual text size it has more than that already (about 85 on a 360pt
  // Android, 100 on a 375pt iPhone), so nothing there changes.
  person: { flex: 1, minWidth: 40 + spacing.md + 80, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  personPressed: { opacity: PRESS_DIM },
  words: { flex: 1, minWidth: 0, gap: 1 },
  name: { ...typography.body, ...font('600'), color: colors.text },
  meta: { ...typography.small, color: colors.textMuted },
  chip: { paddingHorizontal: 7, height: 20, borderRadius: radius.pill, backgroundColor: colors.brandDim, justifyContent: 'center' },
  chipText: { ...typography.caption, letterSpacing: 0.2, color: colors.brand },
  // Remove, Decline: plain words in a soft pill. Approve is the one green one.
  pill: { paddingHorizontal: 12, height: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  pillPressed: { opacity: PRESS_DIM },
  pillText: { ...typography.smallStrong, color: colors.text },
  pillYes: { backgroundColor: colors.text },
  pillYesText: { color: colors.bg },
  more: { padding: 4 },
  // Edit, in the header: the app's quiet compact button.
  edit: { paddingHorizontal: 14, height: buttonShape.smallHeight, borderRadius: buttonShape.smallRadius, ...buttonShape.curve, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  editText: { ...typography.smallStrong, color: colors.text },
});
