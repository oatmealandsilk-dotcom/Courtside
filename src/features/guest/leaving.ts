/**
 * A log out on purpose on the website (Settings → Log out, Account center → Log out everywhere and Delete account,
 * Switch account → Add an account). Guest mode starts the moment the account goes, while the address is still the
 * page the tap was on, and the guest check (AppShell) took that for a guest opening a page that needs an account: it
 * went back a page and asked "Join CourtSide to see this" over the log-in page (sweep Dec 15). Said just before the
 * sign out, this lets the one page change the handler makes land unchecked: until the address is where it sends you,
 * and never longer than LEAVE_MS after the account has gone. The phone apps have no guest mode, so there it is never read.
 */
const LEAVE_MS = 1500;

let leaving: { to: string; since: number | null } | null = null;

/** Just before signing out on purpose, with where the handler goes next ('/sign-in', '/sign-in?add=1', '/'). */
export function leaveOnPurpose(to: string) {
  leaving = { to: to.split('?')[0], since: null };
}

/** The sign out did not happen after all (it failed, and the account is still in): the guest check is as it always was. */
export function stayedSignedIn() {
  leaving = null;
}

/**
 * For the guest check, on a page a guest is on: how many milliseconds more to leave it alone, or 0 to check it now.
 * Counted from the first time it is asked, which is the moment the account has gone.
 */
export function guestCheckWait(pathname: string): number {
  if (!leaving) return 0;
  const now = Date.now();
  if (leaving.since === null) leaving.since = now;
  const left = leaving.since + LEAVE_MS - now;
  if (pathname === leaving.to || left <= 0) {
    leaving = null;
    return 0;
  }
  return left;
}
