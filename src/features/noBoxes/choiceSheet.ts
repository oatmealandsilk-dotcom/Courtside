import { isSupabaseConfigured } from '@/lib/supabase';

/**
 * Pop-ups with more than one answer. LIVE: C, Apple's own (Nov 30). The owner on the "Add a photo" pop-up live
 * till then: "This is wack" (the no-boxes sheet put Cancel, every extra answer and the action in one row built for
 * yes/no, so it wrapped: "Cancel  Choose from library" as words, the ink "Take photo" alone on a second line). From
 * the pictures (~/Desktop/CourtSide-Choice-Sheet, Today | A | B | C) he picked C: "Apples own is the best" ...
 * "Forget both of these are good".
 *
 * Who has more than one answer, and what each gets (none has its own onCancel or look 'today', so on an iPhone all
 * of them get Apple's sheet):
 *   - "Add a clip" (Record video, Choose from library), "Add a photo" (Take photo, Choose from library) and "Add a
 *     photo or video" (Take photo, Record video, Choose from library): askMediaSource in
 *     src/features/compose/mediaSource.ts (no .web sibling), from app/compose.tsx (Create a clip, Create a post, the
 *     session post page's Photo and Clip tiles, a session post's own "Add a photo or video", and Back from the
 *     editor in a new clip or post, to pick again). A computer's browser never asks: straight to the file box.
 *   - Someone else's comment under your post or Instant, held: "<Name>'s comment", Delete and Report, both red
 *     (src/components/CommentRow.tsx).
 *   - An admin holding their own reply: "Restore this reply?" Restore, Delete it instead (red); "Take down this
 *     reply?" Choose a reason (red), Delete it instead (red) (src/components/ThreadReplies.tsx).
 *   - "Remove the tag?" Remove tag, Remove tag and my session, both red, when you kept a copy (app/session-tag.tsx).
 *   - "Send N invites?" Send, Don't send, closing with people picked but not sent (app/group-invite.tsx and
 *     app/group-form.tsx).
 *   iPhone: Apple's own choice sheet (ActionSheetIOS; on iOS 26 and later Apple draws it as a glass card in the
 *     middle): the words, the action, each other answer in order (red where it deletes), Cancel last. It follows the
 *     app's own light or dark. A tap outside is Cancel. It is part of React Native, so no new store build is needed.
 *   Website and Android: A, stacked in the no-boxes sheet. The website has to keep the page's own sheet: a browser
 *     opens its camera or file box only from a tap on the page itself (see mediaSource).
 *
 * Only these change: a yes/no pop-up and the session flows' own questions (look 'today') stay exactly as they were.
 * Every answer keeps its words, order and what it does.
 *   'today' what was live till Nov 30: the one row (it wraps).
 *   'A'     Stacked: the words on top, then the action as a full-width ink button, each other answer as a full-width
 *           row of words under it (red when it deletes), Cancel last, centred and muted. The website the same, and a
 *           computer's centred dialog stacks the same way.
 *   'B'     The centred card from before the no-boxes look (ConfirmOptions.look 'today'), its rows one under the other.
 *   'C'     LIVE. On an iPhone, Apple's own choice sheet (ActionSheetIOS). The website keeps A (a browser opens its
 *           camera or file box only from a tap on the page's own card, see mediaSource), and Android keeps A. So does
 *           a question with its own onCancel (Apple reports a tap outside as Cancel; onCancel runs only on Cancel's
 *           own row). Apple's sheet never holds the question line: iOS can drop it without an answer (ConfirmHost,
 *           inApple).
 *
 * Rollback: CHOICE_SHEET = 'A' (the stacked sheet on the iPhone too) or 'today' (the wrapping row), then an update.
 */
export type ChoiceSheet = 'today' | 'A' | 'B' | 'C';

export const CHOICE_SHEET: ChoiceSheet = 'C';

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
