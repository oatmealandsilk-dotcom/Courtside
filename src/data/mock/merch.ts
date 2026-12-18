import type { MerchItem } from '../types';

/**
 * The demo's Shop: the live store's nine pieces as they were on Dec 18 (courtside.printful.me), with its prices and
 * buy links, in the order migration 243 puts them in. No pictures ship (the repo carries no binary assets), so each
 * piece shows its tinted court card; the demo website's ?merchimg=<address of a folder> puts pictures in, served from
 * that folder as <picture>.jpg (for pictures of the page only).
 */
export const DEMO_MERCH: (MerchItem & { picture: string })[] = [
  { id: 'tee-cream', name: 'Tee', colour: 'Cream', price: 38, buyUrl: 'https://courtside.printful.me/product/courtside-tee-cream', picture: 'tee-cream' },
  { id: 'tee-green', name: 'Tee', colour: 'Green', price: 38, buyUrl: 'https://courtside.printful.me/product/courtside-tee-green', picture: 'tee-green' },
  { id: 'hoodie-cream', name: 'Hoodie', colour: 'Cream', price: 67, buyUrl: 'https://courtside.printful.me/product/courtside-hoodie-cream', picture: 'hoodie-cream' },
  { id: 'hoodie-green', name: 'Hoodie', colour: 'Green', price: 67, buyUrl: 'https://courtside.printful.me/product/courtside-hoodie-green', picture: 'hoodie-green' },
  { id: 'sweatpants-cream', name: 'Sweatpants', colour: 'Cream', price: 62, buyUrl: 'https://courtside.printful.me/product/courtside-sweatpants-cream-6b2534cc8b0c1', picture: 'sweatpants-cream' },
  { id: 'joggers-green', name: 'Joggers', colour: 'Green', price: 62, buyUrl: 'https://courtside.printful.me/product/courtside-joggers-green', picture: 'joggers-green' },
  { id: 'cap-cream', name: 'Cap', colour: 'Cream', price: 29, buyUrl: 'https://courtside.printful.me/product/courtside-cap-cream-6b25660919674', picture: 'cap-cream' },
  { id: 'cap-green', name: 'Cap', colour: 'Green', price: 29, buyUrl: 'https://courtside.printful.me/product/courtside-cap-green', picture: 'cap-green' },
  { id: 'performance-tee', name: 'Performance Tee', colour: 'Cream', price: 48, buyUrl: 'https://courtside.printful.me/product/courtside-performance-tee', picture: 'performance-tee' },
];
