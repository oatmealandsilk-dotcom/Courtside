/**
 * The one name CourtSide shows for a person (Dec 15, owner, asked "show the
 * real name (June Park) everywhere, with @junevolley only on their profile?":
 * "Do what u think is best"): the name on their profile, on every card, clip,
 * comment, list, chat and alert, so the same person never reads as two names.
 *
 * Their @handle stays where it is the point: under the name on their own
 * profile page, as the second line of a search result (and of the lists where
 * you search for someone to message or tag), and wherever @ is typed to tag
 * someone. Someone with no name on file shows their @handle, as before.
 */
export const shownName = (person: { name?: string | null; handle: string }): string =>
  person.name?.trim() || `@${person.handle}`;
