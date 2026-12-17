import { Platform, useWindowDimensions } from 'react-native';
import { isSupabaseConfigured } from '@/lib/supabase';
import { LAYOUT } from '@/lib/useResponsive';
import { spacing } from '@/theme';

/**
 * How posts use a computer's screen on the website (Dec 17, owner, of the website's Community and Feed: "is there a way
 * to utilize more of the screen when vewiing a psot/activity though", then "feel like its just a thin line down the
 * middle almost"). Today a post is a phone's card in the middle of the page (its picture 312 x 390).
 *
 * - 'today':  as it is.
 * - 'spread': each post across the page: its picture large on the left (4:5), who, the numbers, the words and the
 *             buttons beside it on the right, its first comments under them.
 * - 'two':    two posts side by side, left to right then down, in the list's own order; each picture the card's width.
 * - 'three':  three side by side on a wide computer (two on a smaller one).
 *
 * In every look but 'today' the page (Community, the Feed's posts) takes the window's width up to `WIDE_PAGE`, and a post
 * opened on its own page is the spread at the size of the window, with its comments beside it.
 *
 * Website only, on a computer: a phone's browser (narrower than `WIDE_FROM`) and the iPhone app never change.
 * Dec 17, owner, of the options board: "Two across is good, will comments show under the activity like heart rates etc"
 * -> 'two', each tile the picture then who, the numbers, the words and its newest comments.
 * Undo: POST_WIDE back to 'today'.
 */
export type PostWide = 'today' | 'spread' | 'two' | 'three';
export const POST_WIDE = 'two' as PostWide;

/** A window at least this wide is a computer's here (a laptop's 1024 included). */
export const WIDE_FROM = 960;
/** The page's widest, so a line of words or a row of pictures never runs across a whole cinema display. */
export const WIDE_PAGE = 1120;
/** Between two posts side by side. */
export const TILE_GAP = spacing.lg;
/** Three across only with this much page; below it, two. */
const THREE_FROM = 1000;

const LOOKS: readonly PostWide[] = ['today', 'spread', 'two', 'three'];
const asLook = (v: string | null | undefined): PostWide | null => (v && (LOOKS as readonly string[]).includes(v) ? v as PostWide : null);
const KEY = 'courtside-postwide';
let demoLook: PostWide | null = null;
/** The demo website (no Supabase) shows any look for pictures: ?postwide=spread|two|three|today in its address. */
function demoAsked(): PostWide | null {
  if (Platform.OS !== 'web' || isSupabaseConfigured || typeof window === 'undefined') return null;
  try {
    const asked = asLook(new URLSearchParams(window.location.search).get('postwide'));
    if (asked) { window.sessionStorage.setItem(KEY, asked); demoLook = asked; }
    else demoLook = asLook(window.sessionStorage.getItem(KEY)) ?? demoLook;
  } catch {
    // No storage (a private window): the address alone.
  }
  return demoLook;
}
// Read as the app starts, while the address still carries it.
demoAsked();

export interface PostWideNow {
  /** The look on this screen ('today' on a phone, the iPhone, or a narrow window). */
  look: PostWide;
  /** The page's column (Community's, the Feed's posts'): 0 with 'today', when the page keeps its own. */
  column: number;
  /** What the posts have inside it: the column less the page's own margin each side, so they line up with its top. */
  inner: number;
  /** Posts side by side: 1 (one a row), 2 or 3. */
  across: number;
}

const TODAY: PostWideNow = { look: 'today', column: 0, inner: 0, across: 1 };

/** The look and its sizes for this window. */
export function usePostWide(): PostWideNow {
  const { width } = useWindowDimensions();
  if (Platform.OS !== 'web') return TODAY;
  const look = demoAsked() ?? POST_WIDE;
  if (look === 'today' || width < WIDE_FROM) return TODAY;
  // The sidebar's width (useResponsive: a full one from 1200, icons only under it), and a margin either side of the page.
  const sidebar = width >= 1200 ? LAYOUT.sidebar : LAYOUT.sidebarCompact;
  const column = Math.min(WIDE_PAGE, width - sidebar - spacing.xl * 2);
  const inner = column - spacing.lg * 2;
  const across = look === 'two' ? 2 : look === 'three' ? (inner >= THREE_FROM ? 3 : 2) : 1;
  return { look, column, inner, across };
}
