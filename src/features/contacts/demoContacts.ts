import type { ContactMatch } from '@/data/types';
import type { PhoneContact } from './phoneContacts';

/** The demo's own made-up contacts (555-01xx numbers belong to nobody): two are players in it, the rest aren't. */
export const demoContacts: PhoneContact[] = [
  ['Theo P', '+1 919 555 0101'], ['Lena V', '+1 919 555 0102'], ['Ben Holt', '+1 919 555 0103'], ['Owen Marsh', '+1 919 555 0104'], ['Tess Lind', '+1 919 555 0105'],
].map(([name, phone]) => ({ id: phone, name, phones: [phone], emails: [] }));

const players: Record<string, ContactMatch> = {
  '+1 919 555 0101': { id: 'u-theo', handle: 'theo', name: 'Theo Park' },
  '+1 919 555 0102': { id: 'u-lena', handle: 'lena', name: 'Lena Vogel' },
};

export const demoMatches = (phones: string[]): ContactMatch[] => phones.flatMap((phone) => (players[phone] ? [{ ...players[phone], phone }] : []));
