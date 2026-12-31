import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

import { AskCard } from '@/features/profile/AskCard';
import { declinedWords } from '@/features/players/ratingProof';
import { ratingText } from '@/features/players/tennisProfile';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';

/** Where "Not now" is kept, per account: the state it was said to, so a later "not approved" still asks once. */
const laterKey = (me: string) => `courtside-rating-link-later:${me}`;

/**
 * The one calm ask on your own Profile (Dec 16; migration 241) when your rating is above the line and has no link yet,
 * or an admin turned the link down: "Add your rating link". It opens the rating's own page. Once that page has
 * been looked at, Not now puts it away for good on this phone (Dec 31, owner: "don’t let them skip so easiey"; the tag under your name, and Edit profile, still open it); a "not approved" that comes later asks
 * once more. Never a push alert or an email. `asks` is what to ask, null for nothing; `reading` while this device's note
 * on it is still being read. Profile decides when it is its turn (one ask at a time, Dec 31).
 */
export function useRatingAsk(): { asks: 'needs_link' | 'declined' | null; reading: boolean; open: () => void; close?: () => void } {
  const { currentUser } = useApp();
  const claim = currentUser?.profile.ratingClaim;
  const asks = claim && claim.status !== 'pending' ? claim.status : null;
  const me = currentUser?.id;
  // Whether its page was opened from the card since the app started: only then is there a Not now.
  const [seen, setSeen] = useState(false);
  // What Not now was said to (null: not read yet).
  const [later, setLater] = useState<string | null>(null);
  useEffect(() => {
    if (!me) return undefined;
    let live = true;
    AsyncStorage.getItem(laterKey(me)).then((v) => { if (live) setLater(v ?? ''); }, () => { if (live) setLater(''); });
    return () => { live = false; };
  }, [me]);
  const open = () => { setSeen(true); router.push('/rating-proof'); };
  const close = () => {
    if (!me || !asks) return;
    haptics.tap();
    setLater(asks);
    void AsyncStorage.setItem(laterKey(me), asks).catch(() => undefined);
  };
  return { asks: later === null || later === asks ? null : asks, reading: !!asks && later === null, open, close: seen ? close : undefined };
}

export function RatingProofCard({ asks, onOpen, onClose }: { asks: 'needs_link' | 'declined'; onOpen: () => void; onClose?: () => void }) {
  const { currentUser } = useApp();
  if (!currentUser) return null;
  const p = currentUser.profile;
  const number = `${p.skillSystem === 'UTR' ? 'UTR' : 'NTRP'} ${ratingText(p)}`;
  const line = asks === 'declined'
    ? declinedWords(p.ratingClaim?.note)
    : p.skillSystem === 'UTR' ? `Your ${number} shows as “Not verified” until we check your UTR profile.`
    : `Your profile doesn’t show your ${number} until we check your UTR or USTA link.`;
  return <AskCard id={`rating-${asks}`} title={asks === 'declined' ? 'Your rating wasn’t approved' : 'Add your rating link'} line={line} icon="link-outline"
    button={asks === 'declined' ? 'Try another link' : 'Add link'} onPress={onOpen} skip="Not now" onSkip={onClose} />;
}
