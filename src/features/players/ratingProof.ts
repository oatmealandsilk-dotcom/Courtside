/*
 * A high rating needs proof (Dec 16, owner: "how can we prevent people from setting their utr as like 16.5", then
 * "any utr above 10 needs to link their utr or usta profile", then "nrtp above 4.5"). A rating above the line needs
 * a link to the player's own UTR profile or USTA rating page. Until an admin opens that link by hand and approves
 * it, nobody else is shown the number: no level pill, no big figure, never a made-up one in its place. The player
 * sees their own number, marked as being checked. At or below the line nothing changes.
 *
 * The server keeps the same rule (migration 241: rating_needs_proof and the rating_proof_gate trigger), so an app
 * that is older or changed can't publish 16.5 either. Change the two numbers in both places together.
 *
 * UTR and NTRP are only the names of a player's own rating here: CourtSide reads nothing from those sites, and an
 * admin opens the link by hand.
 *
 * Dec 19, owner: "Also high utr can be displayed but it won't be verified". A UTR above the line is shown to everyone
 * while it waits, marked "Not verified", and marked Verified once an admin approves it (migration 250 sets the two
 * markers, ratingUnverified and ratingVerified). The link is still asked for and checked exactly as before. NTRP (and
 * ITF) above the line still shows no number until approved: SHOWN_UNVERIFIED says which scales are shown.
 *
 * Dec 31, owner: UTR shows its decimals only to people who pay for it, so a UTR is checked by its whole number alone
 * (they give 10.5, their UTR page says 10: verified). UTR drops the decimals and never rounds up, so 10.99 is a 10
 * there. The mark names just the part that was checked ("10 verified"): the decimal is the player's own word.
 */
import type { PlayerProfile, RatingClaim, SkillSystem } from '@/data/types';

/** The line: a rating above it needs a link, checked by an admin, before anyone else sees it. */
export const PROOF_LINE = { UTR: 10, NTRP: 4.5 } as const;

/**
 * The one plain line under the link box. The link is never required (owner, Dec 28: "This screen shouldn’t be locked if u
 * don’t link"): without one the number is saved, and this says what others see until it is checked.
 */
export const proofNote = (system: string | undefined) => (system === 'UTR'
  ? `Above ${PROOF_LINE.UTR}, your UTR shows as “Not verified” until we check your profile link.`
  : `Above ${PROOF_LINE.NTRP}, your profile doesn’t show your NTRP until we check your USTA or UTR link.`);

/** The same said in sign-up, which asks for no link: the Profile card (RatingProofCard) asks for it later. */
export const proofLater = (system: string | undefined) => (system === 'UTR'
  ? `Above ${PROOF_LINE.UTR}, it shows as “Not verified”. You can add your UTR link later, on your profile.`
  : `Above ${PROOF_LINE.NTRP}, your profile won’t show the number yet. Add your USTA or UTR link there later to show it.`);

/** The longest link kept (the server keeps no longer). */
export const PROOF_LINK_MAX = 300;

/**
 * Whether this rating needs a link before others see it. ITF is never set by the app, so any ITF number needs
 * one; any other scale is read as NTRP, the way the level pill shows it.
 */
export function needsProof(system: string | undefined, rating: number): boolean {
  if (!Number.isFinite(rating)) return false;
  if (system === 'UTR') return rating > PROOF_LINE.UTR + 1e-9;
  if (system === 'ITF') return true;
  return rating > PROOF_LINE.NTRP + 1e-9;
}

/** "app.utrsports.net/profiles/123" and "https://…" both become a full link. */
export const asLink = (raw: string) => {
  const s = raw.trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};
// A UTR profile lives on utrsports.net; an NTRP rating on usta.com.
export const isUtrLink = (raw: string) => /^https?:\/\/([a-z0-9-]+\.)*utrsports\.net\/\S+/i.test(asLink(raw));
export const isUstaLink = (raw: string) => /^https?:\/\/([a-z0-9-]+\.)*usta\.com\/\S*/i.test(asLink(raw));

/**
 * The link as it is kept and sent: a full link, and when it is too long, its page alone without what follows "?" or
 * "#" (the UTR app's share links carry hundreds of characters of tracking). The server keeps it the same way.
 */
export function proofLinkKept(raw: string): string {
  const link = asLink(raw);
  return link.length > PROOF_LINK_MAX ? link.split('#')[0].split('?')[0] : link;
}

/** A link that can prove a rating: a page on utrsports.net or usta.com, one piece, not too long (the server checks the same). */
export function proofLinkOk(raw: string): boolean {
  const link = proofLinkKept(raw);
  return !!link && link.length <= PROOF_LINK_MAX && !/\s/.test(link) && (isUtrLink(link) || isUstaLink(link));
}

/** What the box says when what is typed is not such a link. */
export const PROOF_LINK_BAD = 'That isn’t a UTR or USTA link. Copy the address of your profile page.';

/**
 * The scales whose number above the line is shown while it waits for its check, marked Not verified (owner, Dec 19:
 * UTR only). The server keeps the same list (migration 250: rating_shown_unverified): change both together.
 */
export const SHOWN_UNVERIFIED: readonly SkillSystem[] = ['UTR'];

/** A rating above the line on a scale that is shown before its check (a UTR above 10): the two markers apply only to it. */
export const shownUnverified = (system: string | undefined, rating: number) =>
  SHOWN_UNVERIFIED.includes(system as SkillSystem) && needsProof(system, rating);

/**
 * Someone else's rating that is waiting for its check: no number is shown for it anywhere. A UTR marked Not verified
 * (migration 250) is shown. The same for anyone who never gave one (0, or none at all), you included.
 */
export const ratingHidden = (p: Pick<PlayerProfile, 'rating' | 'ratingCheck' | 'ratingClaim' | 'ratingUnverified'>) => !(p.rating > 0) || (!!p.ratingCheck && !p.ratingClaim && !p.ratingUnverified);

/** Your own open check, as the small word beside your number ('' when there is none). */
export const claimWord = (p: Pick<PlayerProfile, 'ratingClaim'>) => (!p.ratingClaim ? '' : p.ratingClaim.status === 'pending' ? 'Checking' : 'Needs link');

/** The words of the two marks a high UTR wears (migration 250), the same everywhere. */
export const NOT_VERIFIED = 'Not verified';
export const VERIFIED = 'verified';

/** The part of a UTR anyone can see on its page without paying: the whole number, decimals dropped (10.99 is 10). */
export const wholeUtr = (rating: number) => Math.floor(rating + 1e-9);

/** An approved high UTR's mark, naming only what was checked: "10 verified". */
export const verifiedMark = (rating: number) => `${wholeUtr(rating)} ${VERIFIED}`;

/**
 * A high UTR's mark, for anyone who sees it: "Not verified" while no admin has approved it, "10 verified" once one has (verifiedMark).
 * '' for every other rating (at or below the line, NTRP, ITF), which shows as it always did.
 */
export function verifyWord(p: Pick<PlayerProfile, 'skillSystem' | 'rating' | 'ratingUnverified' | 'ratingVerified'>): string {
  if (!shownUnverified(p.skillSystem, p.rating)) return '';
  if (p.ratingUnverified) return NOT_VERIFIED;
  return p.ratingVerified ? verifiedMark(p.rating) : '';
}

/**
 * The small word after a rating: your own open check's ("Checking", "Needs link", only you ever see it), else a high
 * UTR's mark ("Not verified", "10 verified"); '' for none.
 */
export const ratingMark = (p: Pick<PlayerProfile, 'skillSystem' | 'rating' | 'ratingClaim' | 'ratingUnverified' | 'ratingVerified'>) => claimWord(p) || verifyWord(p);

/** The mark said aloud, after the rating ("UTR 12.5, not verified"). */
export const markSaid = (mark: string) => (mark === 'Checking' ? 'being checked' : mark === 'Needs link' ? 'needs your link' : mark.toLowerCase());

/** The approved number on file for your own profile, when it is above the line (a saved one shown to everyone is one). */
function approvedOf(p: PlayerProfile): { skillSystem: SkillSystem; rating: number; link?: string } | null {
  if (p.ratingApproved) return p.ratingApproved;
  if (!p.ratingClaim && !p.ratingCheck && needsProof(p.skillSystem, p.rating)) return { skillSystem: p.skillSystem, rating: p.rating };
  return null;
}

/**
 * Whether a rating typed on your own profile needs a link: above the line, and not the number an admin already
 * approved (going back to it needs nothing).
 */
export function linkNeededFor(saved: PlayerProfile | undefined, system: string, rating: number): boolean {
  if (!needsProof(system, rating)) return false;
  const approved = saved ? approvedOf(saved) : null;
  return !(approved && approved.skillSystem === system && Math.abs(approved.rating - rating) < 1e-9);
}

/**
 * Your profile as the server files it after a save (migration 241), so the app shows the same at once: a rating at or
 * below the line, or the approved one, has no open check; one above it is waiting, for a link or for an admin.
 */
export function withClaim(next: PlayerProfile, saved: PlayerProfile | undefined, link: string | undefined): PlayerProfile {
  // The two marks are the server's (migration 250): worked out again here, as it works them out.
  const { ratingProofLink: _sent, ratingUnverified: _u, ratingVerified: _v, ...profile } = next;
  if (!linkNeededFor(saved, profile.skillSystem, profile.rating)) {
    const { ratingClaim: _c, ratingCheck: _m, ...open } = profile;
    // The approved number stays on file (going back to it later needs nothing either), with the last link sent.
    const approved = saved ? approvedOf(saved) : null;
    const lastLink = saved?.ratingClaim?.link ?? approved?.link;
    // A high UTR here is the approved one: Verified.
    const marked = shownUnverified(open.skillSystem, open.rating) ? { ...open, ratingVerified: true } : open;
    return approved ? { ...marked, ratingApproved: { skillSystem: approved.skillSystem, rating: approved.rating, ...(lastLink ? { link: lastLink } : {}) } } : marked;
  }
  const was = saved?.ratingClaim;
  const sameClaim = !!was && saved!.skillSystem === profile.skillSystem && saved!.rating === profile.rating;
  // A link sent now; else the one already on file goes on with the new number (never one an admin turned down): the open
  // check's, or the approved number's. (UTR 11 approved, then 12.5: it asked for the link the server had, sweep Dec 30.)
  // Only on the same scale: a page that shows an NTRP is no proof of a UTR.
  const onFile = was ? (was.status !== 'declined' ? { system: saved!.skillSystem, link: was.link } : null)
    : saved?.ratingApproved ? { system: saved.ratingApproved.skillSystem, link: saved.ratingApproved.link } : null;
  const keptLink = link ?? (onFile?.system === profile.skillSystem ? onFile.link : undefined);
  const claim: RatingClaim = sameClaim && !link ? was! : keptLink ? { status: 'pending', link: keptLink } : { status: 'needs_link' };
  // A high UTR is shown to everyone meanwhile, marked Not verified (250); another scale's is shown to nobody else.
  if (shownUnverified(profile.skillSystem, profile.rating)) return { ...profile, ratingClaim: claim, ratingCheck: true, ratingUnverified: true };
  return { ...profile, ratingClaim: claim, ...(profile.ratingApproved ? {} : { ratingCheck: true }) };
}

/**
 * What the link box holds once the scale is changed: the link waiting with your rating goes with the scale it was sent for, so
 * the other scale starts with an empty box, and coming back finds it again. One typed here stays as typed. (NTRP 5.5 with a
 * usta.com link, changed to UTR 12, was checked by the USTA page, sweep Dec 30.)
 */
export function linkOnScale(typed: string, saved: Pick<PlayerProfile, 'skillSystem' | 'ratingClaim'> | undefined, next: string): string {
  const waiting = saved?.ratingClaim?.status === 'pending' ? saved.ratingClaim.link ?? '' : '';
  if (!waiting) return typed;
  if (next === saved!.skillSystem) return typed.trim() ? typed : waiting;
  return typed === waiting ? '' : typed;
}

/** An admin's decline note as one sentence (ends with one full stop, whatever was typed), then what to do next. */
export const declinedWords = (note?: string) => {
  const said = note?.trim().replace(/[\s.]+$/, '');
  return `${said ? `${said}${/[!?]$/.test(said) ? '' : '.'} ` : ''}Send a different link, or change your rating.`;
};
