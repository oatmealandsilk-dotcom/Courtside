import { useCallback } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * The website: the browser's own tab says which page it is on ("Messages · CourtSide"), so two of them, and the steps in
 * the list behind a held Back, can be told apart (sweep Dec 29: all of them said CourtSide). A page with no title of its
 * own keeps the site's. Only for someone logged in: a visitor's page, which is what a search engine reads and a shared link
 * shows, says exactly what public/index.html (or the share page) says.
 */
const WEB = Platform.OS === 'web' && typeof document !== 'undefined';
const SITE = WEB ? document.title : '';
/** After the address has changed: set before it, the page being left took the next one's name in that list. */
const AFTER_MOVE_MS = 150;
let page: { by: object; name: string } | null = null;
let tab: string | null = null;
let named = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function say() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    const name = page?.name ?? tab;
    const words = named && name ? `${name} · ${SITE}` : SITE;
    if (document.title !== words) document.title = words;
  }, AFTER_MOVE_MS);
}

/** From the shell (AppShell): the tab on show, if one is ("Feed"), and whether someone is logged in. */
export function nameBrowserTab(onTab: string | null, loggedIn: boolean) {
  if (!WEB || (tab === onTab && named === loggedIn)) return;
  tab = onTab;
  named = loggedIn;
  say();
}

function useNamed(title: string | undefined) {
  useFocusEffect(useCallback(() => {
    if (!WEB || !title) return undefined;
    const mine = { by: {}, name: title };
    page = mine;
    say();
    // The next page may have said its name already.
    return () => { if (page === mine) { page = null; say(); } };
  }, [title]));
}

/** From a page's own frame (ui/Screen), while it is the page in front. Nothing at all on a phone. */
export const useBrowserTabName: (title: string | undefined) => void = WEB ? useNamed : () => undefined;
