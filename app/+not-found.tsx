import React from 'react';
import { Redirect } from 'expo-router';

/**
 * An address the app has no page for (an old link, a typo): the start page, as a first open goes. Without this file
 * expo-router draws its own developer page ("Unmatched Route", a sitemap), and on the website the green loading screen
 * never left it (found on the live site, Dec 14).
 */
export default function NotFound() {
  return <Redirect href="/" />;
}
