// Sends the current code to every CourtSide build, iPhone and Android, on a
// channel: an instant update, no new build. Usage:  npm run update -- "What changed"
//
// The Supabase address and key come from eas.json's build profile, the same
// ones the build was made with. Without them the update would open in demo
// mode on every tester's phone, so this refuses to run if they are missing.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const eas = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8'));
const channel = process.env.CHANNEL || 'production';
const env = eas.build.production.env ?? {};
if (!env.EXPO_PUBLIC_SUPABASE_URL || !env.EXPO_PUBLIC_SUPABASE_KEY) {
  console.error('eas.json has no Supabase address and key in build.production.env; not publishing.');
  process.exit(1);
}
const platform = process.env.PLATFORM || 'all';
if (!['all', 'ios', 'android'].includes(platform)) {
  console.error(`PLATFORM is "${platform}": it can be ios, android or all; not publishing.`);
  process.exit(1);
}
const message = process.argv.slice(2).join(' ').trim() || 'Fixes';
// --clear-cache (Nov 12): Metro's cache is shared by every worktree (one node_modules), and expo-router's
// cached page list can point at another worktree's app/ folder; a fresh bundle always uses this one's.
// Both platforms (Oct 5). Publishing Android before any Android build exists does
// no harm: no phone is asking for it yet. Publish from main, the branch the
// Android build is made from, or an update would take its Android fixes away
// (Android has its own runtime, 'android-1.0.0', so an update made from older, iPhone-only code never reaches it; see
// app.config.js). PLATFORM=android (or ios) sends to one of the two only.
const run = spawnSync('npx', ['eas-cli@latest', 'update', '--channel', channel, '--environment', 'production', '--platform', platform, '--message', message, '--non-interactive', '--clear-cache'], {
  stdio: 'inherit',
  env: { ...process.env, ...env, EXPO_BASE_URL: '' },
});
process.exit(run.status ?? 1);
