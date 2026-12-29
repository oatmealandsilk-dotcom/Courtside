import { useThemedStyles } from '@/theme/ThemeProvider';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { goBack } from '@/lib/goBack';
import { webHitArea } from '@/lib/webHitArea';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';

import { Press } from '@/components/Press';
import { DragSheet } from '@/components/DragSheet';
import { Avatar } from '@/components/ui';
import type { AffiliateStats, Invitee, ReferralCandidate } from '@/data/types';
import { AffiliateDashboard } from '@/features/invite/AffiliateDashboard';
import { inviteLink, shortInviteLink } from '@/features/invite/referral';
import { FRIENDS_LINE } from '@/features/invite/friendsWords';
import { notKnownAdult } from '@/features/players/age';
import * as haptics from '@/lib/haptics';
import { copyLink, shareOutside } from '@/lib/shareOutside';
import { show as showToast } from '@/lib/toast';
import { useStillLoading } from '@/lib/useStillLoading';
import { useApp } from '@/store/AppContext';
import { colors, radius, spacing, typography, buttonShape } from '@/theme';
import { shownName } from '@/features/people/shownName';

const joinedOn = (iso: string) => {
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? 'Joined' : `Joined ${at.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
};
const time = (iso: string) => { const t = Date.parse(iso); return Number.isNaN(t) ? 0 : t; };

/** How long the page waits to hear whether someone is an affiliate before showing the plain page. */
const WAIT_MS = 1200;
/** The last answer, for whom: the next open while the app is open shows the right page at once (and asks again). */
let known: { userId: string; stats: AffiliateStats | null } | null = null;

/**
 * Your invite link, and who joined through it. A friend who joins through it
 * follows you (and can be followed back). It says only that: whether someone
 * shows on a map depends on their age and their Location switch.
 *
 * Two ways in. After a first post (`?first=1`, the toast) it asks "Who do you
 * hit with?" and offers Later; from Settings → Invites and anywhere else it
 * is simply "Invite friends".
 *
 * Below, the people who joined through you, in one list, newest first, under
 * "Joined · N". Who has counted (migration 85) is the paid invite partners'
 * business, and only their own page below says it (owner, Dec 14: "Hide
 * 'Counted' on the Invite page for regular players?" Yes). No money is shown
 * here either, so nobody is promised a dollar.
 *
 * The sheet fits its contents once both the count and the list are in, so
 * it never first fits a short page and then has to grow (Oct 6).
 *
 * Tapping someone closes the sheet first and then opens their profile, in
 * its place: opening it while the sheet was still closing left the sheet's
 * invisible backdrop over the page underneath (Oct 6).
 *
 * The paid invite partners (the affiliates, on the server's list, migration
 * 147) get their dashboard here instead (Oct 6, owner: "for affiliates their
 * screen looks kind ass to see their referrals"): what they have earned,
 * paid and owed, the rewards ladder, their link and code, and their players
 * with whether each counted (src/features/invite/AffiliateDashboard). The
 * page asks the server first and shows nothing below the title until it
 * knows which page to show (never longer than WAIT_MS; the plain page then,
 * and the dashboard should the answer come after). The answer is kept for
 * the next time the page opens while the app is open, and an affiliate whose
 * next ask goes unanswered keeps their page: no other says who counted.
 * Everyone else, and everyone before migration 147 runs, gets the plain page.
 */
export default function Invite() {
  const styles = useThemedStyles(styleDefinitions);
  const { first } = useLocalSearchParams<{ first?: string }>();
  const onboarding = first === '1';
  const { currentUser, actions } = useApp();
  // A teen, or anyone not known to be an adult: their friends, no poster.
  const friendsOnly = !currentUser || notKnownAdult(currentUser);
  const [closeSignal, setCloseSignal] = useState(0);
  const [copied, setCopied] = useState(false);
  const [joined, setJoined] = useState<number | null>(null);
  const [people, setPeople] = useState<Invitee[] | null>(null);
  // For an affiliate: who joined without a code lately. Not waited for: the card keeps its size either way.
  const [claimable, setClaimable] = useState<ReferralCandidate[] | null>(null);
  // Both asked for and answered (or failed): only then is the sheet sized to what is in it.
  const [loaded, setLoaded] = useState(false);
  const [contentH, setContentH] = useState(0);
  const userId = currentUser?.id ?? '';
  // An affiliate's numbers, null for the plain page, undefined while not known yet. Never on the first-post prompt.
  const [affiliate, setAffiliate] = useState<AffiliateStats | null | undefined>(() => (onboarding ? null : known?.userId === userId ? known.stats : undefined));
  const [waited, setWaited] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  // Opened from a link, the account is still on its way: asked before it is here, the answer was "not an affiliate" and
  // "No one has joined through you yet", so an affiliate saw the plain page first and then their own in its place.
  const still = useStillLoading();
  // Copy tapped again while it says Copied: the word stays its full time from the last tap (one clock each).
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const copiedCodeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (still) return undefined;
    let on = true;
    void Promise.allSettled([
      actions.countReferrals().then((n) => { if (on) setJoined(n); }),
      actions.fetchMyInvitees().then((list) => { if (on) setPeople(list); }),
      onboarding ? null : actions.fetchMyAffiliate().then(
        (stats) => { known = { userId, stats }; if (on) setAffiliate(stats); },
        // Could not ask: someone already known to be an affiliate stays one.
        () => { if (on) setAffiliate((was) => (was === undefined ? null : was)); },
      ),
    ]).then(() => { if (on) setLoaded(true); });
    return () => { on = false; };
  }, [actions, onboarding, userId, still]);
  const isAffiliate = !!affiliate;
  useEffect(() => {
    if (!isAffiliate) return undefined;
    let on = true;
    actions.fetchReferralCandidates().then((list) => { if (on) setClaimable(list); }, () => undefined);
    return () => { on = false; };
  }, [actions, isAffiliate, userId]);
  // Never kept waiting: past this the plain page shows (an affiliate's answer after it still brings the dashboard).
  useEffect(() => {
    if (still || affiliate !== undefined) return undefined;
    const timer = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, [affiliate, still]);
  const mode: 'affiliate' | 'plain' | 'deciding' = affiliate ? 'affiliate' : affiliate === null || waited ? 'plain' : 'deciding';
  // Who to open once the sheet has gone (their profile takes its place), or nobody: back to where it was opened.
  const goingTo = useRef<string | null>(null);
  const open = (id: string) => { goingTo.current = id; setCloseSignal((n) => n + 1); };
  const dismissed = () => {
    const id = goingTo.current;
    if (id) router.replace(`/user/${id}`);
    else goBack('/profile');
  };
  // An affiliate with a short code (migration 157) shares the short link
  // (courtsidebase.com/?ref=blick); everyone else their join link.
  const shortCode = mode === 'affiliate' ? affiliate?.code : undefined;
  const link = shortCode ? shortInviteLink(shortCode) : currentUser ? inviteLink(currentUser.handle) : '';
  const share = async () => {
    try {
      const said = await shareOutside('Hit with me on CourtSide', link);
      // Closed without sending: nothing happened.
      if (said === null) return;
      haptics.commit();
      // A browser with no share sheet copied it instead: said, or the button seems to do nothing.
      if (said) showToast({ title: said, icon: 'link-outline' });
    } catch { /* the sheet was closed */ }
  };
  const copy = async () => { if (!(await copyLink(link))) { showToast({ title: `Copy this link: ${link}`, icon: 'link-outline' }); return; } haptics.tap(); setCopied(true); clearTimeout(copiedTimer.current); copiedTimer.current = setTimeout(() => setCopied(false), 1600); };
  // An affiliate's code, typed at "Invited by?": their short code when they
  // have one (migration 157), else their @handle (migration 80).
  const code = shortCode ?? currentUser?.handle ?? '';
  const copyCode = async () => {
    if (!code) return;
    if (!(await copyLink(code))) { showToast({ title: `Your code is ${code}`, icon: 'link-outline' }); return; }
    haptics.tap();
    setCopiedCode(true);
    clearTimeout(copiedCodeTimer.current);
    copiedCodeTimer.current = setTimeout(() => setCopiedCode(false), 1600);
  };
  // Newest first. An affiliate's own page has the ones who counted on top.
  const countedFirst = mode === 'affiliate';
  const list = useMemo(() => [...(people ?? [])].sort((a, b) => (countedFirst ? Number(!!b.countedAt) - Number(!!a.countedAt) : 0) || time(b.joinedAt) - time(a.joinedAt)), [people, countedFirst]);
  const count = list.length || joined || 0;
  const tools = Platform.OS !== 'web' || !friendsOnly ? (
    <>
      {Platform.OS !== 'web' ? (
        <Press accessibilityRole="link" accessibilityLabel="Find friends from your contacts" onPress={() => router.replace('/find-contacts')} style={styles.poster}>
          <Ionicons name="people-outline" size={18} color={colors.text} />
          <Text style={styles.posterText}>Find friends from your contacts</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </Press>
      ) : null}
      {/* Never for a teen (or anyone not known to be an adult): a poster naming where they
          play would put them in front of strangers (the same rule as EarlyInvite's card). */}
      {friendsOnly ? null : (
        <Press accessibilityRole="link" accessibilityLabel="Print a poster for your club" onPress={() => router.replace('/club-poster')} style={styles.poster}>
          <Ionicons name="print-outline" size={18} color={colors.text} />
          <Text style={styles.posterText}>Print a poster for your club</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
        </Press>
      )}
    </>
  ) : null;
  return (
    <DragSheet fitContent closeSignal={closeSignal} onDismissed={dismissed} peekFraction={0.9} contentHeight={loaded && contentH ? contentH : undefined} header={
      <View style={styles.headerRow}>
        <Text style={styles.heading}>{mode === 'affiliate' ? 'Affiliate program' : mode === 'deciding' ? ' ' : onboarding ? 'Who do you hit with?' : 'Invite friends'}</Text>
        {/* hitSlop on a phone, the same room on the website (which ignores hitSlop), drawn where it was. */}
        <Press reach={false} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={webHitArea(11)} onPress={() => setCloseSignal((n) => n + 1)}>
          <Ionicons name="close" size={22} color={colors.textMuted} />
        </Press>
      </View>
    }>
      {/* Not measured while it is still deciding which page to show: that empty body's height, kept, was what the sheet
          first fitted once all was in, before the page itself was measured, so it dipped and grew again (sweep Dec 15). */}
      <ScrollView contentContainerStyle={styles.body} onContentSizeChange={(_, h) => { if (mode === 'deciding') return; const r = Math.ceil(h); if (r !== contentH) setContentH(r); }}>
        {mode === 'affiliate' && affiliate && currentUser ? (
          <AffiliateDashboard
            stats={affiliate}
            people={people ? list : null}
            peopleAsked={loaded}
            userId={currentUser.id}
            code={code}
            link={link}
            friendsOnly={friendsOnly}
            copied={copied}
            copiedCode={copiedCode}
            onShare={share}
            onCopy={copy}
            onCopyCode={copyCode}
            onOpen={open}
            onClaim={() => router.replace('/invite-claim')}
            claimable={claimable}
            tools={tools}
          />
        ) : mode === 'deciding' ? null : (
          <>
          <Text style={styles.lead}>{friendsOnly ? FRIENDS_LINE : 'Send them your link. When they join, they follow you, and you can follow them back.'}</Text>
          <View style={styles.linkBox}>
            <Ionicons name="link-outline" size={16} color={colors.textMuted} />
            <Text style={styles.link} numberOfLines={1}>{link.replace('https://', '')}</Text>
          </View>
          <View style={styles.actions}>
            <Press accessibilityRole="button" accessibilityLabel="Share your invite link" onPress={share} style={styles.primary}>
              <Ionicons name="paper-plane-outline" size={16} color={colors.bg} />
              <Text style={styles.primaryText}>Share link</Text>
            </Press>
            <Press accessibilityRole="button" accessibilityLabel="Copy your invite link" onPress={copy} style={styles.secondary}>
              <Text style={styles.secondaryText}>{copied ? 'Copied' : 'Copy'}</Text>
            </Press>
          </View>
          {tools ? <View style={styles.more}>{tools}</View> : null}
          {list.length > 0 ? (
            <View style={styles.people}>
              <Text style={styles.groupLabel}>{`Joined · ${list.length}`}</Text>
              {list.map((p) => {
                const name = shownName(p);
                return (
                  <Press key={p.id} accessibilityRole="link" accessibilityLabel={`${name}. Open profile`} onPress={() => open(p.id)} style={styles.person}>
                    <Avatar name={p.name || p.handle} seed={p.id} uri={p.avatarUrl} size={36} />
                    <View style={styles.personText}>
                      <Text style={styles.personName} numberOfLines={1}>{name}</Text>
                      {/* When they joined (their real name above is the only name, Dec 15: the @handle is on their profile). */}
                      <Text style={styles.personNote} numberOfLines={1}>{joinedOn(p.joinedAt)}</Text>
                    </View>
                  </Press>
                );
              })}
            </View>
          ) : (
            <Text style={styles.count}>{!loaded ? ' ' : count === 0 ? 'No one has joined through you yet.' : `${count} ${count === 1 ? 'player has' : 'players have'} joined through you.`}</Text>
          )}
          {onboarding ? (
            <Press accessibilityRole="button" accessibilityLabel="Later" onPress={() => setCloseSignal((n) => n + 1)} style={styles.later}>
              <Text style={styles.laterText}>Later</Text>
            </Press>
          ) : null}
          </>
        )}
      </ScrollView>
    </DragSheet>
  );
}

const styleDefinitions = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  heading: { ...typography.title, color: colors.text },
  body: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md, paddingBottom: spacing.xl },
  lead: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
  linkBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, height: 44, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  link: { ...typography.small, color: colors.text, flex: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  primary: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: buttonShape.height, borderRadius: buttonShape.radius, ...buttonShape.curve, backgroundColor: colors.text },
  primaryText: { ...typography.bodyStrong, color: colors.bg },
  // Wide enough for "Copied", so it never grows as it says so.
  secondary: { minWidth: 96, height: buttonShape.height, paddingHorizontal: 20, borderRadius: buttonShape.radius, ...buttonShape.curve, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...typography.bodyStrong, color: colors.text },
  more: { gap: 0 },
  poster: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  posterText: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  count: { ...typography.small, color: colors.textFaint, textAlign: 'center', paddingVertical: spacing.sm },
  people: { paddingTop: spacing.xs },
  groupLabel: { ...typography.smallStrong, color: colors.textMuted, marginBottom: spacing.xs },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: 6 },
  personText: { flex: 1, minWidth: 0 },
  personName: { ...typography.bodyStrong, color: colors.text },
  personNote: { ...typography.small, color: colors.textMuted },
  later: { alignSelf: 'center', minHeight: 44, minWidth: 88, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg },
  laterText: { ...typography.smallStrong, color: colors.textMuted },
});
