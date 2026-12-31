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
let last: { me: string; result: Result } | null = null;

/**
 * Checking your contacts, for Find friends and for Invite players on a hit. On an iPhone Apple's own question comes first
 * (`ask`), and nothing is sent until `run`, the tap on the page that says what happens to them. The numbers and emails go
 * once and are not kept (migration 88); names never leave the phone.
 */
export function useContacts(first: ContactsPhase) {
  const { actions, currentUserId: me } = useApp();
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
      await actions.loadPeople(matches.map((m) => m.id));
      // Which contact each player came from, so the row can say "Mum" as well as their name here.
      const byDetail = new Map<string, PhoneContact>();
      contacts.forEach((c) => { c.phones.forEach((p) => byDetail.set(p, c)); c.emails.forEach((e) => byDetail.set(e.trim().toLowerCase(), c)); });
      const matched = new Set<string>();
      const found = matches.map((match) => {
        const contact = (match.phone && byDetail.get(match.phone)) || (match.email && byDetail.get(match.email.toLowerCase())) || undefined;
        if (contact) matched.add(contact.id);
        return { match, contactName: contact?.name };
      });
      const others = contacts.filter((c) => !matched.has(c.id) && c.phones.length).sort((a, b) => a.name.localeCompare(b.name));
      const answer = { found, others, shared: some ? contacts.length : null };
      last = { me, result: answer };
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
    if (!last || last.me !== me) return false;
    setResult(last.result);
    setPhase('done');
    return true;
  }, [me]);

  /** An iPhone that shared only some: Apple's page to add people, then a new check. */
  const more = useCallback(async () => { if (await shareMoreContacts()) await run(); }, [run]);

  // Back from the phone's Settings with Contacts now allowed: carry straight on (Android; an iPhone opens the app anew).
  useEffect(() => {
    if (phase !== 'denied' || Platform.OS !== 'android') return undefined;
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void run(); });
    return () => sub.remove();
  }, [phase, run]);

  return { phase, ...result, run, ask, recall, more };
}
