/**
 * A hashtag the way a post saves it: "#" then letters (any language), digits or "_", so "#clay-court" is #clay.
 * One rule for saving a post's tags, showing them after its caption and lighting them up in the words (RichText).
 */
export const HASHTAG = /#[\p{L}\p{N}_]+/gu;

/** The hashtags in some words, lower-cased, each once: what a post or thread saves as its tags. */
export function hashtagsIn(body: string | undefined): string[] {
  return Array.from(new Set((body ?? '').match(HASHTAG)?.map((tag) => tag.slice(1).toLowerCase()) ?? []));
}

/**
 * A post's tags that its caption does not already say. A challenge entry
 * carries #longestrally both in its words and as a tag; showing the tags
 * after the caption repeated it ("#longestrally #longestrally").
 */
export function tagsNotInCaption(body: string | undefined, tags: string[]): string[] {
  const said = new Set(hashtagsIn(body));
  return tags.filter((t) => !said.has(t.toLowerCase()));
}
