import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

import type { ContactMatch } from '@/data/types';
import * as haptics from '@/lib/haptics';
import { useApp } from '@/store/AppContext';
import { askContacts, contactsShared, readContacts, shareMoreContacts, type PhoneContact } from './phoneContacts';

export type Found = { match: ContactMatch; contactName?: string };
export type ContactsPhase = 'asking' | 'start' | 'reading' | 'done' | 'denied' | 'ask-again' | 'unavailable' | 'limit' | 'failed';
/** What a check found: the players among them, the rest (with a number to text), and how many people the phone shared when it wasn't all of them. */
type Result = { found: Found[]; others: PhoneContact[]; shared: number | null };

const NOTHING: Result = { found: [], others: [], shared: null };

/**
 * The last check's answer, while the app is open: opening the list again doesn't send them again (an account has ten
 * checks a day). Only ever in the phone's memory, never written down, and only for the account that checked.
 */
let last: { me: string; at: number; result: Result } | null = null;
/** Someone added to your phone since shows up again after this long. */
const KEPT_MS = 10 * 60_000;

/** A number however it is written in the phone: its last ten digits. */
const digits = (phone: string) => phone.replace(/\D/g, '').slice(-10);

/**
 * Checking your contacts, for Find friends and for Invite players on a hit. On an iPhone Apple's own question comes first
 * (`ask`), and nothing is sent until `run`, the tap on the page that says what happens to them. The numbers and emails go
 * once and are not kept (migration 88); names never leave the phone. `showing`: its page is the one on screen.
 */
export function useContacts(first: ContactsPhase, showing = true) {
  const { actions, currentUserId: me, users } = useApp();
  const known = useRef(users);
  known.current = users;
  const [phase, setPhase] = useState<ContactsPhase>(first);
  const [result, setResult] = useState<Result>(NOTHING);
  const on = useRef(true);
  useEffect(() => { on.current = true; return () => { on.current = false; }; }, []);
  const busy = useRef(false);

  const run = useCallback(async () => {
    if (busy.current || !me) return;
    busy.current = true;
    setPhase('reading');
    try {
      const contacts = await readContacts();
      if (contacts === 'denied' || contacts === 'ask-again' || contacts === 'unavailable') { if (on.current) setPhase(contacts); return; }
      const some = (await contactsShared()) === 'some';
      const phones = [...new Set(contacts.flatMap((c) => c.phones))];
      const emails = [...new Set(contacts.flatMap((c) => c.emails.map((e) => e.trim().toLowerCase())))];
      const matches = await actions.matchContacts(phones, emails);
      if (matches === 'limit' || !matches) { if (on.current) setPhase(matches === 'limit' ? 'limit' : 'failed'); return; }
      // Someone the app hasn't met yet: their level and picture, and whether they can be asked.
      // Not reached: said as a failed check, or a friend who is here would be in neither list.
      // (Asked only about the ones not here yet: one already here would answer for all of them.)
      const here = new Set(known.current.map((u) => u.id));
      const fresh = matches.map((m) => m.id).filter((id) => !here.has(id));
      if (fresh.length && (await actions.loadPeople(fresh)) === 'failed') { if (on.current) setPhase('failed'); return; }
      // Which contact each player came from, so the row can say "Mum" as well as their name here.
      const byDetail = new Map<string, PhoneContact>();
      contacts.forEach((c) => { c.phones.forEach((p) => byDetail.set(p, c)); c.emails.forEach((e) => byDetail.set(e.trim().toLowerCase(), c)); });
      const matched = new Set<string>();
      const found = matches.map((match) => {
        const contact = (match.phone && byDetail.get(match.phone)) || (match.email && byDetail.get(match.email.toLowerCase())) || undefined;
        if (contact) matched.add(contact.id);
        return { match, contactName: contact?.name };
      });
      // The same person under a second card in the phone is here too, not someone to invite. By the very number or email
      // that found them: a home phone two people share says nothing.
      const theirs = new Set(matches.flatMap((m) => [...(m.phone ? [digits(m.phone)] : []), ...(m.email ? [m.email.trim().toLowerCase()] : [])]));
      const others = contacts.filter((c) => !matched.has(c.id) && c.phones.length && !c.phones.some((p) => theirs.has(digits(p))) && !c.emails.some((e) => theirs.has(e.trim().toLowerCase()))).sort((a, b) => a.name.localeCompare(b.name));
      const answer = { found, others, shared: some ? contacts.length : null };
      last = { me, at: Date.now(), result: answer };
      if (!on.current) return;
      setResult(answer);
      setPhase('done');
      haptics.commit();
    } catch {
      if (on.current) setPhase('failed');
    } finally { busy.current = false; }
  }, [actions, me]);

  /** Apple's question, straight from the tap. Allowed: 'start', the page that says what happens to them. */
  const ask = useCallback(async () => {
    const got = await askContacts();
    const next: ContactsPhase = got === 'granted' ? 'start' : got;
    if (on.current) setPhase(next);
    return next;
  }, []);

  /** This session's last answer, shown at once. False when there is none. */
  const recall = useCallback(() => {
    if (!last || last.me !== me || Date.now() - last.at > KEPT_MS) return false;
    void actions.loadPeople(last.result.found.map((f) => f.match.id));
    setResult(last.result);
    setPhase('done');
    return true;
  }, [actions, me]);

  /** An iPhone that shared only some: Apple's page to add people, then a new check. */
  const more = useCallback(async () => { if (await shareMoreContacts()) await run(); }, [run]);

  // Back from the phone's Settings with Contacts now allowed: carry straight on (Android; an iPhone opens the app anew).
  // Only while the page that said so is still up: gone back from it, nothing is sent.
  useEffect(() => {
    if (!showing || phase !== 'denied' || Platform.OS !== 'android') return undefined;
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void run(); });
    return () => sub.remove();
  }, [phase, run, showing]);

  return { phase, ...result, run, ask, recall, more };
}
