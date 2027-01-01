import { Linking, Platform } from 'react-native';

import type { Lesson } from '@/data/types';

/* A lesson into your own calendar: people on the website get no phone alerts, so their calendar is what reminds them. */

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
/** Commas, semicolons and line breaks mean something in a calendar file. */
const plain = (words: string) => words.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');

/** The website hands over a calendar file (Apple's, Google's and Outlook's all open one); the app opens Google's own page. */
export async function addToCalendar(lesson: Lesson, title: string): Promise<void> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const file = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CourtSide//Lessons//EN', 'BEGIN:VEVENT', `UID:${lesson.id}@courtsidebase.com`, `DTSTAMP:${stamp(new Date().toISOString())}`,
      `DTSTART:${stamp(lesson.startsAt)}`, `DTEND:${stamp(lesson.endsAt)}`, `SUMMARY:${plain(title)}`, `LOCATION:${plain(lesson.place.name)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Tennis lesson', 'TRIGGER:-PT2H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const url = URL.createObjectURL(new Blob([file], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tennis-lesson.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return;
  }
  await Linking.openURL(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${stamp(lesson.startsAt)}/${stamp(lesson.endsAt)}&location=${encodeURIComponent(lesson.place.name)}`);
}
