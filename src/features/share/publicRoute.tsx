import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { CourtSpinner } from '@/components/CourtSpinner';
import type { ShareKind } from '@/data/types';
import { EmptyState } from '@/components/ui';
import { SharedPage } from '@/features/share/SharedPage';
import { routeId } from '@/lib/routeId';
import { useApp } from '@/store/AppContext';
import { useHoldWebLoader } from '@/lib/webLoader';
import { colors } from '@/theme';

/**
 * A page that a shared link can open: signed in, the page itself; signed
 * out, its public look (SharedPage) instead of a bounce to sign-in. AppShell
 * lets these addresses through without an account (see publicPaths).
 */
export function publicRoute(kind: ShareKind, Screen: React.ComponentType): React.ComponentType {
  function PublicRoute() {
    const { currentUserId, ready, authResolved, isGuest } = useApp();
    const id = routeId(useLocalSearchParams<{ id?: string }>().id);
    if (currentUserId) return <Screen />;
    if (!ready || !authResolved) return <Waiting />;
    // A guest reads a thread in the app itself, replies and all (guest mode, Oct 17).
    if (isGuest && kind === 'question') return <GuestThread id={String(id ?? '')} Screen={Screen} />;
    // And a clip or photo from a link plays in the app's own feed page (found in review, Oct 17:
    // the owner's "clicked a Reddit link ... view videos" case used to get only a still card).
    if (isGuest && kind === 'post') return <GuestPost id={String(id ?? '')} Screen={Screen} />;
    return <SharedPage kind={kind} id={String(id ?? '')} />;
  }
  PublicRoute.displayName = `PublicRoute(${kind})`;
  return PublicRoute;
}

// On the website the loader stays up over it until the page is in (useHoldWebLoader), so it is rarely seen there.
function Waiting() {
  useHoldWebLoader();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}><CourtSpinner size={32} /></View>;
}

/** It could not be asked for (offline): said as that, with a way to ask again, never as something locked or gone. */
const Failed = ({ what, onRetry }: { what: string; onRetry: () => void }) => <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}><EmptyState icon="cloud-offline-outline" title={`Couldn’t load this ${what}`} body="Check your connection and try again." action={{ label: 'Try again', onPress: onRetry }} /></View>;

/** Asks for the thing once, and again on `retry`: 'asking', then 'answered' (here, or not for a guest) or 'failed' (no answer). */
function useLook(id: string, load: (id: string) => Promise<unknown>): { look: 'asking' | 'answered' | 'failed'; retry: () => void } {
  const [look, setLook] = useState<'asking' | 'answered' | 'failed'>('asking');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setLook('asking');
    void load(id).then(() => 'answered' as const, () => 'failed' as const).then((got) => { if (live) setLook(got); });
    return () => { live = false; };
  }, [id, load, tries]);
  return { look, retry: () => setTries((n) => n + 1) };
}

/**
 * A thread for a guest: the real thread page when it is one a guest may read
 * (guest_thread, migration 164), else the shared link's calm locked card,
 * which says nothing about whose it was.
 */
function GuestThread({ id, Screen }: { id: string; Screen: React.ComponentType }) {
  const { questions, actions } = useApp();
  const { look, retry } = useLook(id, actions.loadThread);
  if (questions.some((q) => q.id === id)) return <Screen />;
  return look === 'failed' ? <Failed what="thread" onRetry={retry} /> : look === 'answered' ? <SharedPage kind="question" id={id} /> : <Waiting />;
}

/**
 * A post for a guest: the real post page, the clip playing, when it is one
 * a guest may see (guest_post, migration 164), else the shared link's calm
 * locked card, which says nothing about whose it was.
 */
function GuestPost({ id, Screen }: { id: string; Screen: React.ComponentType }) {
  const { posts, actions } = useApp();
  const { look, retry } = useLook(id, actions.loadPost);
  if (posts.some((p) => p.id === id)) return <Screen />;
  return look === 'failed' ? <Failed what="post" onRetry={retry} /> : look === 'answered' ? <SharedPage kind="post" id={id} /> : <Waiting />;
}
