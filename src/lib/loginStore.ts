/**
 * Where the login is kept: the browser's or the phone's own storage, as always, with one difference while it is being
 * logged out. It is taken off the device first (takeOff), and only this page still holds it, in its memory, so the last
 * things can be told to the server with it (signOut in AppContext). A page closed or reloaded meanwhile has let go of it
 * by itself, and no other tab, and nothing opened later, finds it.
 */
export interface DeviceStore {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}
interface Login { access_token: string; refresh_token: string }
/** A login on its way out, as it was last renewed. `on`: things are still asked with it here. */
export interface LeavingLogin { id: string; raw: string; on: boolean }

const read = (raw: string | null): Login | null => {
  try {
    const login = raw ? (JSON.parse(raw) as Partial<Login> | null) : null;
    return login?.access_token && login.refresh_token ? { access_token: login.access_token, refresh_token: login.refresh_token } : null;
  } catch { return null; }
};

/** The middle part of an access key as text. By hand, so a phone reads it exactly as a browser does. */
const readKey = (token: string): string => {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let held = 0;
  let bits = 0;
  let text = '';
  for (const letter of token.split('.')[1] ?? '') {
    held = ((held << 6) | letters.indexOf(letter)) & 0xffff;
    bits += 6;
    if (bits >= 8) { bits -= 8; text += String.fromCharCode((held >> bits) & 0xff); }
  }
  return text;
};
/** The login's own id: the same each time it is renewed, a new one whenever somebody logs in, the same person too. */
export function loginIdOf(login: Login | null): string | null {
  try {
    const said = login ? (JSON.parse(readKey(login.access_token)) as { session_id?: unknown }).session_id : null;
    if (typeof said === 'string' && said) return said;
  } catch { /* It says none: its key stands in. */ }
  return login?.refresh_token ?? null;
}

/** `shared`: other tabs keep their login in the same place (a browser). */
export function loginStore(device: DeviceStore, key: string, shared: boolean) {
  let leaving: LeavingLogin | null = null;
  // The keys of logins logged out of since the app opened: a change to the account that was still being saved then
  // writes its whole login back, and that is never kept, whoever has logged in since.
  const gone = new Set<string>();
  // The logins this page itself has put on the device, and how many times it did.
  const wrote = new Set<string>();
  let turn = 0;
  // A phone: the login in use, as it was last read or put there.
  let inUse: string | null = null;
  /** Somebody else's login, or a newer one, kept by another tab since: it is the one that counts. */
  const newer = (): string | null => {
    const now = shared ? (device.getItem(key) as string | null) : null;
    return now && !gone.has(read(now)?.refresh_token ?? '') ? now : null;
  };
  return {
    /** For the sign-in library. */
    storage: {
      getItem(k: string) {
        if (k !== key || !leaving) {
          const got = device.getItem(k);
          const at = turn;
          if (k === key && !shared) void Promise.resolve(got).then((raw) => { if (turn === at) inUse = loginIdOf(read(raw)); }, () => undefined);
          return got;
        }
        const now = newer();
        if (now) { leaving = null; return now; }
        return leaving.on ? leaving.raw : null;
      },
      setItem(k: string, value: string) {
        if (k !== key) return device.setItem(k, value);
        const login = read(value);
        if (login && leaving && loginIdOf(login) === leaving.id) {
          // Renewed on its way out: in this page's memory only.
          gone.add(login.refresh_token);
          leaving.raw = value;
          return undefined;
        }
        if (login && gone.has(login.refresh_token)) return undefined;
        // Somebody logged in: from here on the login is theirs.
        leaving = null;
        turn += 1;
        const id = loginIdOf(login);
        if (id) wrote.add(id);
        inUse = id;
        return device.setItem(k, value);
      },
      removeItem(k: string) {
        if (k !== key || !leaving) return device.removeItem(k);
        leaving.on = false;
        return undefined;
      },
    } satisfies DeviceStore,
    /** Takes the login off the device; in a browser within this very call. Null when there was none. */
    async takeOff(): Promise<LeavingLogin | null> {
      const at = turn;
      const going = inUse;
      const asked = device.getItem(key);
      const raw = typeof asked === 'string' || !asked ? asked : await asked;
      // A phone's storage can take longer to say so than somebody takes to log in again: the login there is that one by now.
      // (The same one, only renewed meanwhile, still goes.)
      if (turn !== at && inUse !== going) return null;
      const login = read(raw);
      // None there: the one already on its way out, if any (a second tap).
      if (!raw || !login) return leaving;
      const out: LeavingLogin = { id: loginIdOf(login) ?? login.refresh_token, raw, on: true };
      gone.add(login.refresh_token);
      leaving = out;
      await Promise.all([key, `${key}-user`, `${key}-code-verifier`].map((k) => device.removeItem(k)));
      return out;
    },
    /** Nothing more is asked with it here. Gives back what it was, for ending it on the server. */
    stop(out: LeavingLogin): Login | null { out.on = false; return read(out.raw); },
    /** It has left: the storage is the device's again. */
    left(out: LeavingLogin) { if (leaving === out) leaving = null; },
    /** A saved account picked again (its login goes on, renewed): it is kept as any other. */
    comesBack(login: Login) { leaving = null; gone.delete(login.refresh_token); },
    wasLeft: (login: { refresh_token: string }) => gone.has(login.refresh_token),
    /** Whether another tab logged this one in. */
    fromElsewhere: (login: Login): boolean => shared && !wrote.has(loginIdOf(login) ?? ''),
    /** Whether this login is the one the device keeps, or the one this page is logging out. */
    keeps(login: Login): boolean {
      const id = loginIdOf(login);
      if (leaving?.id === id) return true;
      try { return !shared || loginIdOf(read(device.getItem(key) as string | null)) === id; } catch { return true; }
    },
  };
}
