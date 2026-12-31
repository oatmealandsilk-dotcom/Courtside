import { Linking, Platform } from 'react-native';

import type { HitRequest } from '@/data/types';
import { daysAhead } from '@/features/hits/format';
import { dayMoment } from '@/features/hits/anytime';
import { inviteLink } from '@/features/invite/referral';
import { shareLink } from '@/lib/shareLink';
import { shareOutside } from '@/lib/shareOutside';
import type { PhoneContact } from './phoneContacts';

/** Their first name, as you have it in your phone. */
export const firstName = (c: PhoneContact) => c.name.split(' ')[0];

/** Your own texting app, open on a text to them, ready to send: you send it, never CourtSide. A phone with no texting gets the share sheet. */
export async function textContact(contact: PhoneContact, words: string, link: string): Promise<void> {
  const body = encodeURIComponent(`${words} ${link}`);
  const to = contact.phones[0].replace(/[^\d+]/g, '');
  try { await Linking.openURL(Platform.OS === 'ios' ? `sms:${to}&body=${body}` : `sms:${to}?body=${body}`); } catch {
    try { await shareOutside(words, link); } catch { /* Nothing here can send it: the hit still has its own Share. */ }
  }
}

/** "today", "tomorrow", "Saturday", "on Jan 12". */
const hitDay = (startsAt: string): string => {
  const day = dayMoment(startsAt);
  const ahead = daysAhead(day, new Date());
  return ahead <= 0 ? 'today' : ahead === 1 ? 'tomorrow' : ahead < 7 ? day.toLocaleDateString([], { weekday: 'long' }) : `on ${day.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
};

/**
 * Asking someone who isn't on CourtSide to a hit. Someone not known to be an adult never sends where they play: their
 * text has the day and a link to join CourtSide, not the hit's.
 */
export function textToHit(contact: PhoneContact, hit: Pick<HitRequest, 'id' | 'startsAt'>, handle: string, teen: boolean): Promise<void> {
  return teen ? textContact(contact, `Want to hit ${hitDay(hit.startsAt)}? Find me on CourtSide:`, inviteLink(handle))
    : textContact(contact, `Want to hit ${hitDay(hit.startsAt)}? I set one up on CourtSide. Tap to say you’re in:`, shareLink('hit-request', hit.id, handle));
}
