import type { MerchItem } from '../types';

/**
 * The demo's Shop: the live store's nine pieces as they were on Dec 18 (courtside.printful.me), with its
 * buy links and its prices up $2 (Dec 28, supabase/owner/shop_prices_plus_2.sql), in the order migration 243 puts them in. No pictures ship (the repo carries no binary assets), so each
 * piece shows its tinted court card; the demo website's ?merchimg=<address of a folder> puts pictures in, served from
 * that folder as <picture>.jpg (for pictures of the page only).
 *
 * `images` are the store's own pictures of each piece (Dec 19, owner: "Should be able to see front of sweatshirt
 * design"), front first, as on its page there and in migration 252: its page swipes through them. The tester blocks
 * other sites only with --offline, and then each shows its court card. The cream cap and green joggers had left the store by Dec 19.
 */
export const DEMO_MERCH: (MerchItem & { picture: string })[] = [
  { id: 'tee-cream', name: 'Tee', colour: 'Cream', price: 40, buyUrl: 'https://courtside.printful.me/product/courtside-tee-cream', picture: 'tee-cream',
    images: ['https://cdn.printful.me/t/quick-stores/variants/212255546b25369f1140b', 'https://cdn.printful.me/t/quick-stores/variants/212255546b25369f32427'] },
  { id: 'tee-green', name: 'Tee', colour: 'Green', price: 40, buyUrl: 'https://courtside.printful.me/product/courtside-tee-green', picture: 'tee-green',
    images: ['https://cdn.printful.me/t/quick-stores/variants/212255696b253707df113', 'https://cdn.printful.me/t/quick-stores/variants/212255696b2537080982b'] },
  { id: 'hoodie-cream', name: 'Hoodie', colour: 'Cream', price: 69, buyUrl: 'https://courtside.printful.me/product/courtside-hoodie-cream', picture: 'hoodie-cream',
    images: ['https://cdn.printful.me/t/quick-stores/variants/212257416b261b7663a8e', 'https://cdn.printful.me/t/quick-stores/variants/212257416b261b768b626', 'https://cdn.printful.me/t/quick-stores/variants/212257416b261b76a5d63', 'https://cdn.printful.me/t/quick-stores/variants/212257416b261b76bc415'] },
  { id: 'hoodie-green', name: 'Hoodie', colour: 'Green', price: 69, buyUrl: 'https://courtside.printful.me/product/courtside-hoodie-green', picture: 'hoodie-green',
    images: ['https://cdn.printful.me/t/quick-stores/variants/212258396b261bc42785a', 'https://cdn.printful.me/t/quick-stores/variants/212258396b261bc44999f', 'https://cdn.printful.me/t/quick-stores/variants/212258396b261bc45fdce', 'https://cdn.printful.me/t/quick-stores/variants/212258396b261bc475c92'] },
  { id: 'sweatpants-cream', name: 'Sweatpants', colour: 'Cream', price: 64, buyUrl: 'https://courtside.printful.me/product/courtside-sweatpants-cream-6b2534cc8b0c1', picture: 'sweatpants-cream',
    images: ['https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce2b2cd', 'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce4bad5', 'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce6346b', 'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce7a9fd', 'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ce90ff2', 'https://cdn.printful.me/t/quick-stores/variants/212456326b2534cea5d00', 'https://cdn.printful.me/t/quick-stores/variants/212456326b2534cebc98e', 'https://cdn.printful.me/t/quick-stores/variants/212456326b2534ced29e2'] },
  { id: 'joggers-green', name: 'Joggers', colour: 'Green', price: 64, buyUrl: 'https://courtside.printful.me/product/courtside-joggers-green', picture: 'joggers-green' },
  { id: 'cap-cream', name: 'Cap', colour: 'Cream', price: 31, buyUrl: 'https://courtside.printful.me/product/courtside-cap-cream-6b25660919674', picture: 'cap-cream' },
  { id: 'cap-green', name: 'Cap', colour: 'Green', price: 31, buyUrl: 'https://courtside.printful.me/product/courtside-cap-green', picture: 'cap-green',
    images: ['https://cdn.printful.me/t/quick-stores/variants/212276386b261b2daa539', 'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2dcfa06', 'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2deaa22', 'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2e0d64b', 'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2e28464', 'https://cdn.printful.me/t/quick-stores/variants/212276386b261b2e47a4e'] },
  { id: 'performance-tee', name: 'Performance Tee', colour: 'Cream', price: 50, buyUrl: 'https://courtside.printful.me/product/courtside-performance-tee', picture: 'performance-tee',
    images: ['https://cdn.printful.me/t/quick-stores/variants/212259936b24a7743fab7', 'https://cdn.printful.me/t/quick-stores/variants/212259936b24a774563ca'] },
];
