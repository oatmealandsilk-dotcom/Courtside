import type { RatingCheckEntry } from '../types';
import { isoDaysAgo } from '@/lib/format';

/**
 * The demo's ratings waiting for an admin (migration 241's rating_checks_for_review, in its shape), for Settings →
 * Admin → Ratings with ?admin=1. Mira's UTR 10.4 is above the line, so her profile carries the server's markers
 * (mock/users: ratingCheck, ratingUnverified) and her number shows marked Not verified until it is approved here
 * (migration 250). The link is a stand-in: the
 * admin opens it by hand, and CourtSide reads nothing from that site.
 */
export const demoRatingChecks: RatingCheckEntry[] = [
  {
    userId: 'u-mira',
    name: 'Mira Okafor',
    handle: 'miraplays',
    system: 'UTR',
    rating: 10.4,
    link: 'https://app.utrsports.net/profiles/0000000',
    status: 'pending',
    submittedAt: isoDaysAgo(1),
  },
];
