import * as Notifications from 'expo-notifications';

import { LOG_A_SESSION, STREAK_REMINDER as REMINDER } from '@/features/notifications/whereTo';
import { CHANNEL, setUpNotificationChannels } from '@/features/push/channels';

/**
 * A streak of two days or more with nothing yet today: one quiet reminder at
 * 7pm, set on the phone itself (no server involved). Anything logged or posted
 * today takes it away again, once this app is open (a tracker's session logged by the server, or one from the website,
 * is not seen until then, so the words suit a day already logged too). Never asks for permission; if alerts are off, it
 * simply does nothing.
 */
export async function planStreakReminder(streakAtRisk: number): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(REMINDER).catch(() => undefined);
    if (streakAtRisk < 2) return;
    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) return;
    const at = new Date();
    at.setHours(19, 0, 0, 0);
    if (at.getTime() < Date.now() + 60_000) return;
    await setUpNotificationChannels();
    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER,
      content: { title: `Keep your ${streakAtRisk}-day streak`, body: 'Played today? Make sure it’s logged.', data: { href: LOG_A_SESSION } },
      // Android files it under Reminders (see push/channels); an iPhone ignores the channel.
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL.reminders },
    });
  } catch { /* a reminder is a nicety */ }
}
