/**
 * Whether a form's words are ones CourtSide refuses (migration 117), for what is in its boxes once the answer is in. The
 * check can take four seconds on a slow connection, and a typo put right meanwhile was dropped: the page closed with the
 * words of the tap saved (sweep Dec 29). `words` reads the boxes as they are now; if they changed while they were being
 * asked about, they are asked about again.
 */
export async function refusedAsTyped(ask: (texts: string[]) => Promise<boolean>, words: () => string[]): Promise<boolean> {
  for (;;) {
    const asked = words();
    const refused = await ask(asked);
    if (words().join('\n') === asked.join('\n')) return refused;
  }
}
