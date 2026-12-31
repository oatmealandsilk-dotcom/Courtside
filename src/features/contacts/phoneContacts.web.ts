import { isSupabaseConfigured } from '@/lib/supabase';
import { demoContacts } from './demoContacts';
import type { PhoneContact } from './phoneContacts';

export type { PhoneContact } from './phoneContacts';

/** A browser cannot read the phone's contacts: this lives in the phone app only. */
export function canReadContacts(): boolean {
  return false;
}

/** The demo website (no database) plays "Look in my contacts" with made-up people, for the auto-tester and pictures. Never the real one. */
export const canLookInContacts = (): boolean => !isSupabaseConfigured;

export async function readContacts(): Promise<PhoneContact[] | 'denied' | 'ask-again' | 'unavailable'> {
  return isSupabaseConfigured ? 'unavailable' : demoContacts;
}

export async function askContacts(): Promise<'granted' | 'denied' | 'unavailable'> {
  return 'unavailable';
}

export async function contactsShared(): Promise<'all' | 'some'> {
  return 'all';
}

export async function shareMoreContacts(): Promise<boolean> {
  return false;
}
