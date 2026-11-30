import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * Pop-ups with more than one answer (Nov 30, owner on "Add a photo": "This is wack"). In the no-boxes sheet
 * (ConfirmHost, spot 2) Cancel, every extra answer (`also`) and the action shared one row built for yes/no, so with
 * an extra answer the row wrapped: "Cancel  Choose from library" as words, the ink "Take photo" alone on a second
 * line. Who has one: "Add a photo" / "Add a clip" / "Add a photo or video" (mediaSource), a comment's Delete + Report
 * (CommentRow), an admin's Restore + Delete it instead (ThreadReplies), Remove tag + Remove tag and my session
 * (session-tag), Send + Don't send (group-invite, group-form).
 *
 * Only those change; a yes/no pop-up stays exactly as it is. Every answer keeps its words, order and what it does.
 *   'today' what is live: the one row (it wraps).
 *   'A'     Stacked: the words on top, then the action as a full-width ink button, each other answer as a full-width
 *           row of words under it (red when it deletes), Cancel last, centred and muted. The website the same, and a
 *           computer's centred dialog stacks the same way.
 *   'B'     The centred card from before the no-boxes look (ConfirmOptions.look 'today'), its rows one under the other.
 *   'C'     On an iPhone, Apple's own choice sheet (ActionSheetIOS). The website keeps A (a browser opens its camera or
 *           file box only from a tap on the page's own card, see mediaSource), and Android keeps A. So does a question
 *           with its own onCancel (Apple reports a tap outside as Cancel; onCancel runs only on Cancel's own row).
 *           Apple's sheet never holds the question line: iOS can drop it without an answer (ConfirmHost, inApple).
 *
 * Nothing changes until the owner picks from the pictures (~/Desktop/CourtSide-Choice-Sheet).
 */
export type ChoiceSheet = 'today' | 'A' | 'B' | 'C';

export const CHOICE_SHEET: ChoiceSheet = 'today';

const LOOKS: readonly ChoiceSheet[] = ['today', 'A', 'B', 'C'];

/**
 * The look in use. A demo build (no Supabase) can be bundled with EXPO_PUBLIC_CHOICE_SHEET=today|A|B|C for the
 * pictures; the live website and the store apps always follow CHOICE_SHEET.
 */
export function choiceSheet(): ChoiceSheet {
  if (isSupabaseConfigured) return CHOICE_SHEET;
  const built = process.env.EXPO_PUBLIC_CHOICE_SHEET as ChoiceSheet | undefined;
  return built && LOOKS.includes(built) ? built : CHOICE_SHEET;
}
