import { Asset } from 'expo-asset';
import { Platform, type ImageSourcePropType } from 'react-native';

import type { SurfacePreference } from '@/data/types';

/**
 * The four courts on "Pick your court", photographs of real courts: hard, clay and grass from above, and a hall seen from
 * its net, as no one can look into it from above. All are free for commercial use (Unsplash License); who took them is in
 * assets/courts/CREDITS.md. Each is a little darker at the foot, where the words stand.
 * 1440 wide, cut from the full-size originals: a phone draws them about 1300 to 1600 wide as the camera moves in, and at 1080
 * they went soft (owner, Dec 28: "the quality of the sign-up picture needs to be better").
 * The hall's floor was yellow-green; it is recolored to Melbourne's two blues (owner, Dec 28), its light and wear kept.
 */
export const COURT_PHOTOS: Record<SurfacePreference, ImageSourcePropType> = {
  hard: require('../../../../assets/courts/hard.webp'),
  clay: require('../../../../assets/courts/clay.webp'),
  grass: require('../../../../assets/courts/grass.webp'),
  indoor: require('../../../../assets/courts/indoor.webp'),
};

/**
 * Each picture's colour along the screen's top and foot, its shades counted in (measured at a phone's size): what an
 * iPhone's browser carries on with behind its clock and address bar (src/lib/barTint.web.ts). A new picture needs its own.
 */
export const COURT_EDGES: Record<SurfacePreference, [top: string, foot: string]> = {
  hard: ['#1C3626', '#192919'], clay: ['#444834', '#16271D'], grass: ['#2F4E39', '#12271E'], indoor: ['#343329', '#122825'],
};

/** How far down each picture a shorter or wider screen looks, so the court itself is always in view. */
export const COURT_FOCUS: Record<SurfacePreference, `${number}%`> = { hard: '48%', clay: '36%', grass: '28%', indoor: '41%' };

/**
 * Each court very small and soft, written here so there is nothing to fetch: what stands in its place until the photo is in
 * (owner, Dec 28, of the plain green that stood there: "It looks green for a bit").
 */
export const COURT_SOFT: Record<SurfacePreference, string> = {
  hard: 'data:image/webp;base64,UklGRqoBAABXRUJQVlA4IJ4BAAAQDQCdASokAE4APt1kqU+opaOiKJgLoRAbiWIArZw00PkEAwzlQp4hLsu4YBjz8orebUequY1uQ51AZOrP5LA3Hw8CHBCdevzUrJwnUMnBNKB0NDWCPUesxEw7bY13aK9BuRwYTEh/nDQzEZ2HSeRQAAD+8N0s1Ajxxckq8aZAHnExgHLurQJIBK5ps2f3jW15NBHkO3ewEqs8XlPhd4JGObYT89AYdeeejK9HlINsiaUPOgIlDVUMXkdXHfQgPvC8rTfgzhpaeSkV0iDherj0YsgaNpp1bI1Ffz/d9W2bdjHhXVkH3MBq3MdTbg7xeYTLAsJ8CIXG25VR1u5LInWgp7zXsxeXqIQGu8KE4o7wALae/Yk4REbSjKghVBJlYrlmkI7OVKxkDGYCHKqb8EzSh2MSLomGvvZos//7ILS8vIEq0JOXrDqp8SJVbn0RBEr8DQkFZoGkVA+7k97SSUmmio0MCZNVMZqUo4hV+3FMgUducHBsPlGUT+87dpvaMR5UW234AKnSLZbw8AnE9foF3MYalbV2+JLghtyuoAA=',
  clay: 'data:image/webp;base64,UklGRmwBAABXRUJQVlA4IGABAAAQCgCdASokAE4APt1apkyopSOiMRQNsRAbiWIAtoPZSjQO/mRp09f+V+1WRnyKiawlTG1F/hR6iWxs2wN7bjTZNAo4MgHr84uN6L4rTzQubwjECtzoRgSdEAD+7Qqz7iHmbQgYfXKn43dB6oGw/zh+2MbwAn7SzLPs+BQQD2OTVLLS76k6e/szbf6/LHY/gge0NVGxR2b707/TU+rHChym1X4idKAxEXqM5eONzYoDCP52aaZxlhcpQtyUqUcadkZb27r+A04FIO36MdlqyUm72qqXhQu6huV5T3A8CoSKL3SbArMeS7+J2wdB4Se6RPcC2cUxVa5EZAUpDk39kzc/KtSNaOHuJ/mCgLoRFsuPiadJg/hKJ4kdZD/9qN3uzBPZ/Uf4nFp7sXIytmfBSmfeDl6MC42DbDxY45ciza1BlgxQgBbTsUU2nWKX/V15jlHrvSREkJgVtrPgqwf2qsAA',
  grass: 'data:image/webp;base64,UklGRoIBAABXRUJQVlA4IHYBAACQCwCdASokAE4APtlcp0yoJSOiMRgLaQAbCWMAwnhoD/QFV070yKi/9jbpMvT9CxcRJJpde3mfVITytWuxmBX3VSJyahHd9G5MvjUNux87uMKc/TkMNqv0iSPtPhxfzaslHRHVIAD+gR2WvmXxk2VDnwFXGf0cTrMowGG5fX8rtysnxrVDbO0creLrWHCWEQrbd5HFas4uJboaSv2sONPkimREtoHYR5QCKVgBNezMB4m48xmf7LGr1Zok+hasB6B6Lx8bhoB8ccbPjjeoHFVGKqPc4irN5JVIoXAzgMj/IoVuCLj08Urwd1POhrQBUDV7bm3Kjjxq76jhVgZxDczcVHqEJ3Ju8LVn46QrppuZbsoW+kTePhp99VV/kgHR/uDEiKf6ITlhbBsldnWNmvLDfJxl/Mc8Jrg0vWie2XIQpydIyVrRd3Okox4w5kldEIz+R0cf6f7Xcz1QlnwxNOb8SwkgFUD5SpAhuigADeSz9wM9YwAAAA==',
  indoor: 'data:image/webp;base64,UklGRmoBAABXRUJQVlA4IF4BAACwCACdASokAE4APt1mqVCopSOjqJQLoRAbiWMAwYgwRgv3BPFgsqCI3/mHWzznOLKyTP73YIBG7UgW9J/6NIT4jdpBo9VsH8hiEp0VmOgA/vbKahPFP0glV5lqH5r1bJaKmY7UrgoZI4NGKULNxBvfb2nztN9ggkGWrSoYiTbzxy0Vt1DlaULc4ydGYgtEGOiG1bZNXnBn5Ub1VEh3gJdHM8Yuv0tRgCA5QdH/xRgy3ca7S0U6YD7KZLbMFHKDTgxzDWoimqf4HcYKTHy42u5Z7e5qgpHjegTwh7XFM2xyZmoaoq3xk7e5bciak6hWAI7ZdUWS0cv2pSH++t9l/+XwKyaGehv6JWZdAPPls4/Ix3Pcukbqf4fJF74t3PznksA4zxsC+YBVhIhYxEh3iaLygTLgGwJIRqNXTFuv70zrTBS6u4nWMMTPCNBEgtB9jxvvWErrgGnm8Nex26cAAA==',
};

/** A court's photo in within this long says the others may come too, before they are picked. */
const QUICK_MS = 1500;
/**
 * Whether the courts not picked yet are worth fetching once the first is in. The phone app has them with it. In a browser
 * the three are 1.9 MB, so only where the first one came quickly; elsewhere each comes when it is picked, over its soft copy.
 */
export function restOfCourtsToo(first: SurfacePreference): boolean {
  if (Platform.OS !== 'web' || typeof performance === 'undefined') return true;
  const uri = Asset.fromModule(COURT_PHOTOS[first] as number).uri;
  const took = performance.getEntriesByType('resource').filter((e) => e.name.endsWith(uri)).map((e) => e.duration);
  return !took.length || Math.max(...took) < QUICK_MS;
}

/** Kept, so the browser keeps the picture ready to draw. */
let ahead: HTMLImageElement | null = null;
/**
 * Fetches the first court while the page before it is still being answered. Only in a browser: the phone app has its
 * pictures with it.
 */
export function courtAhead() {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || ahead) return;
  const uri = Asset.fromModule(COURT_PHOTOS.hard as number).uri;
  ahead = new window.Image();
  ahead.src = uri;
  // A miss is nothing: the page itself asks again.
  ahead.decode?.().catch(() => { ahead = null; });
}
