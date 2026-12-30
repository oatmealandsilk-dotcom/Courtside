import { router } from 'expo-router';

/*
 * A page used to ask the server for what it shows only once it had been built, a tenth of a second after the tap on a
 * quick phone and a third or more on a slow one. The tap already says where it goes, so the asking starts with it, and
 * the page is given the answer already on its way (each ask below hands the same one back while it is out).
 *
 * Only what the page asks for anyway, so the server is asked nothing more than before, and it alone still decides what
 * may be seen. A page opened some other way (a link, Back) asks for itself, as it always has.
 */

/** What the store can start on, by who or what the page is about. */
export interface Asks {
  /** A player's page: their posts. */
  player: (id: string) => void;
  /** Followers and Following. */
  follows: (id: string) => void;
  /** A thread: its replies. */
  thread: (id: string) => void;
  /** A court's page: what players say of it, who follows it, how it is now. */
  court: (id: string) => void;
}

let asks: Asks | null = null;
/** The store's own; returns the way to take it back. */
export function keepAsks(mine: Asks): () => void {
  asks = mine;
  return () => { if (asks === mine) asks = null; };
}

/** Starts on what the page at `href` will show; nothing for any other page. */
export function askAhead(href: unknown) {
  if (!asks || !href) return;
  const to = typeof href === 'string' ? href : (href as { pathname?: string }).pathname ?? '';
  const given = typeof href === 'string' ? undefined : (href as { params?: Record<string, unknown> }).params;
  const [path, query = ''] = to.split('#')[0].split('?');
  const [, page, name] = path.split('/');
  const said = (key: string) => { const pair = query.split('&').find((p) => p.startsWith(`${key}=`)); return pair ? decodeURIComponent(pair.slice(key.length + 1)) : undefined; };
  const of = (key: string) => { const v = given?.[key] ?? said(key); return typeof v === 'string' && v ? v : undefined; };
  const id = name && !name.startsWith('[') ? decodeURIComponent(name) : of('id');
  if (page === 'follows') { const who = of('userId'); if (who) asks.follows(who); return; }
  if (!id) return;
  if (page === 'user') asks.player(id);
  else if (page === 'question') asks.thread(id);
  else if (page === 'court') asks.court(id);
}

/** Every page opened by a tap goes through the router's push, so this is the one place it needs to be. */
const push = router.push;
router.push = ((...to: Parameters<typeof push>) => {
  // (Nothing here may ever stop a page from opening.)
  try { askAhead(to[0]); } catch { /* the page asks for itself */ }
  return push(...to);
}) as typeof push;
