import { AppState } from 'react-native';

/*
 * Dates, times and numbers put into words, and names put in order, without starting from nothing each time (Dec 30).
 *
 * The phone app's engine makes a whole new formatter on every toLocaleDateString, toLocaleTimeString and toLocaleString
 * (it looks the language up, builds the pattern, asks iOS for a formatter), and a whole new comparer for every single
 * localeCompare, so sorting a hundred names made about six hundred of them. Making one costs far more than using it, and
 * the app does both on rows, in sorts and as pages are drawn, in a hundred places. inWords (format.ts) keeps its own;
 * this keeps the rest, once, for every place there is and every one to come.
 *
 * Each one asks for exactly what it asked for before: the kept formatter is made from the same language and the same
 * options, and in the engine both ways end in the very same call, so the words are the same letter for letter
 * (scripts/kept-words-check.mjs compares them). Anything out of the ordinary (no options, a date that is not one, an
 * option not known here) goes the engine's own way. They are let go when the phone moves to another time zone, and when
 * the app comes back to the front, where its 12 or 24-hour clock or its region may have been changed meanwhile.
 *
 * Phones only: a browser keeps its own. Imported early (app/_layout.tsx), before anything is put into words.
 */
/** More kinds than this and they are let go: the app has about forty. */
const MOST = 120;
const dates = new Map<string, (at: number) => string>();
const numbers = new Map<string, (n: number) => string>();
const orders = new Map<string, (a: string, b: string) => number>();
let zone: number | null = null;

function letGo() {
  dates.clear();
  numbers.clear();
  orders.clear();
}

let away = false;
AppState.addEventListener('change', (state) => {
  if (state === 'background') away = true;
  else if (state === 'active' && away) { away = false; letGo(); }
});

/** The language asked for: '' for the phone's own (nothing, or an empty list), a name, or null for anything else. */
const language = (locales: unknown): string | null =>
  (locales === undefined || (Array.isArray(locales) && !locales.length) ? '' : typeof locales === 'string' ? locales : null);

function keep<T>(store: Map<string, T>, lang: string, options: object | undefined, make: (locales: string | undefined) => T): T {
  const key = options ? `${lang}|${JSON.stringify(options)}` : lang;
  let made = store.get(key);
  if (!made) {
    if (store.size >= MOST) store.clear();
    made = make(lang || undefined);
    store.set(key, made);
  }
  return made;
}

type DateWords = 'toLocaleDateString' | 'toLocaleTimeString';
/** What must be asked for by name for each to say just that: without any, the engine adds its own (a date's numbers, a time's seconds). */
const DATE_PARTS = ['weekday', 'year', 'month', 'day'] as const;
const TIME_PARTS = ['hour', 'minute', 'second'] as const;

function keepDateWords(name: DateWords, parts: readonly (keyof Intl.DateTimeFormatOptions)[]) {
  const own = Date.prototype[name];
  Date.prototype[name] = function words(this: Date, locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string {
    const lang = language(locales);
    if (lang !== null && options && !options.dateStyle && !options.timeStyle && parts.some((part) => options[part] !== undefined)) {
      try {
        const at = this.getTime();
        if (at === at) {
          const now = new Date().getTimezoneOffset();
          if (zone !== now) { dates.clear(); zone = now; }
          return keep(dates, lang, options, (locale) => new Intl.DateTimeFormat(locale, options).format)(at);
        }
      } catch { /* the engine's own way, below */ }
    }
    return own.call(this, locales as Intl.LocalesArgument, options);
  };
}

try {
  keepDateWords('toLocaleDateString', DATE_PARTS);
  keepDateWords('toLocaleTimeString', TIME_PARTS);

  const ownNumber = Number.prototype.toLocaleString;
  // eslint-disable-next-line no-extend-native
  Number.prototype.toLocaleString = function words(this: number, locales?: Intl.LocalesArgument, options?: Intl.NumberFormatOptions): string {
    const lang = language(locales);
    if (lang !== null) {
      try { return keep(numbers, lang, options, (locale) => new Intl.NumberFormat(locale, options).format)(Number(this)); } catch { /* below */ }
    }
    return ownNumber.call(this, locales as Intl.LocalesArgument, options);
  };

  const ownOrder = String.prototype.localeCompare;
  // eslint-disable-next-line no-extend-native
  String.prototype.localeCompare = function order(this: string, that: string, locales?: Intl.LocalesArgument, options?: Intl.CollatorOptions): number {
    const lang = language(locales);
    if (lang !== null) {
      try { return keep(orders, lang, options, (locale) => new Intl.Collator(locale, options).compare)(String(this), String(that)); } catch { /* below */ }
    }
    return ownOrder.call(this, that, locales as Intl.LocalesArgument, options);
  };
} catch {
  // An engine that will not have these replaced: as it was.
}
