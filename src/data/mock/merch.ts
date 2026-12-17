import type { MerchItem } from '../types';

/**
 * The demo's Merch page: the four pieces from the owner's mockups (Dec 17), each in cream and in court green. The
 * prices are stand-ins until the print partner's store exists, and Buy opens the partner's home page. No pictures
 * ship (the repo carries no binary assets), so each piece shows its tinted court card; the demo website's
 * ?merchimg=<address of a folder> puts the mockups in, served from that folder (for pictures of the page only).
 */
export const DEMO_MERCH: (MerchItem & { picture: string })[] = [
  { id: 'hoodie-cream', name: 'Hoodie', colour: 'Cream', price: 55, buyUrl: 'https://www.printful.com', picture: 'hoodie-cream-front' },
  { id: 'hoodie-green', name: 'Hoodie', colour: 'Green', price: 55, buyUrl: 'https://www.printful.com', picture: 'hoodie-green-front' },
  { id: 'sweatpants-cream', name: 'Sweatpants', colour: 'Cream', price: 48, buyUrl: 'https://www.printful.com', picture: 'sweatpants-cream' },
  { id: 'sweatpants-green', name: 'Sweatpants', colour: 'Green', price: 48, buyUrl: 'https://www.printful.com', picture: 'sweatpants-green' },
  { id: 'hat-cream', name: 'Hat', colour: 'Cream', price: 28, buyUrl: 'https://www.printful.com', picture: 'hat-cream' },
  { id: 'hat-green', name: 'Hat', colour: 'Green', price: 28, buyUrl: 'https://www.printful.com', picture: 'hat-green' },
  { id: 'tagline-cream', name: 'Growing the Game sweatpants', colour: 'Cream', soon: true, picture: 'sweatpants-cream-the' },
  { id: 'tagline-green', name: 'Growing the Game sweatpants', colour: 'Green', soon: true, picture: 'sweatpants-green-the' },
];
