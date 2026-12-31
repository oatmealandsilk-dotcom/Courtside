import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { CourtSpinner } from '@/components/CourtSpinner';
import { CAMPAIGNS } from '@/features/guest/campaign';
import { isSupabaseConfigured } from '@/lib/supabase';
import { remote } from '@/data/remote';
import { handleFromText, isBatchCode, rememberReferrer, takeInviteCourt } from '@/features/invite/referral';
import { InvitedOnIphone } from '@/features/invite/InvitedOnIphone';
import { isAppleMobileBrowser } from '@/lib/browserDevice';
import { courtHref } from '@/features/players/courtLink';
import { useApp } from '@/store/AppContext';
import { colors } from '@/theme';

/** How long the server may take to say whose link this is, before the website's sign-up opens as it always did. */
const ASK_MS = 1500;

/**
 * Whether the name on a link is a player's, now: only then does the page for iPhones say it and ask for it to be typed,
 * so a made-up link never puts a word there. A username let go of ("held") is not: setup in the app would not find it,
 * while the website still credits it. Nor is a code or a campaign's label (some of those the server calls taken too).
 */
async function isPlayer(handle: string): Promise<boolean> {
  if (!/^[a-z0-9_]{2,24}$/.test(handle) || CAMPAIGNS.includes(handle) || isBatchCode(handle)) return false;
  if (!isSupabaseConfigured) return true;
  const said = await Promise.race([
    remote.handleStatus(handle).catch(() => null),
    new Promise<null>((done) => { setTimeout(() => done(null), ASK_MS); }),
  ]);
  return said === 'taken';
}

/**
 * Where an invite link lands. The handle on it (and the court, when the
 * link carries one) is remembered, then the person is sent to make an
 * account (or, already signed in, straight into the app: on that court's
 * page, else its start page — the store claims the invite the moment there
 * is an account to claim it, and Find Players opens the court after sign-up).
 */
export default function Join() {
  const { ref, court, name, lat, lng } = useLocalSearchParams<{ ref?: string; court?: string; name?: string; lat?: string; lng?: string }>();
  const { currentUserId, authResolved, actions } = useApp();
  // On an iPhone with no account yet: the page that offers the iPhone app, and says whose link this was.
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    // A saved login is still being read: wait for it, or a signed-in visitor
    // is sent to "Create your account" for a moment, then bounced home, and
    // the invite (and its court) is never opened for them.
    if (!authResolved) return undefined;
    let live = true;
    // The court a link can carry ("my court"): kept with the handle, opened once the person is in.
    const place = court && name && lat && lng ? { id: String(court), name: String(name), lat: Number(lat), lng: Number(lng) } : null;
    (async () => {
      if (ref) await rememberReferrer(String(ref), place);
      if (!live) return;
      if (currentUserId) {
        await actions.claimPendingReferral();
        const there = await takeInviteCourt();
        if (there) router.replace(courtHref(there)); else router.replace('/');
      }
      else if (ref && isAppleMobileBrowser() && await isPlayer(handleFromText(String(ref)))) { if (live) setAsk(true); }
      else if (live) router.replace({ pathname: '/sign-in', params: { mode: 'create' } });
    })();
    return () => { live = false; };
  }, [ref, court, name, lat, lng, currentUserId, authResolved, actions]);
  if (ask) return <InvitedOnIphone handle={handleFromText(String(ref))} onWebsite={() => router.replace({ pathname: '/sign-in', params: { mode: 'create' } })} />;
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}><CourtSpinner size={32} /></View>;
}
