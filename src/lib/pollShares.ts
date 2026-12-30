/**
 * Each answer's share of a poll in whole percent, adding up to 100: each was rounded by itself, so 1 vote and 7 read 13% and
 * 88% (sweep Dec 29). Answers with the same votes always show the same number, so three even ones are 33% each: where that
 * keeps the sum off 100, it is as near as it can be, under rather than over.
 */
export function pollShares(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const exact = (count: number) => (count * 100) / total;
  // Every different number of votes with a leftover is rounded either down or up: at most as many as a poll has answers.
  const kinds = [...new Set(counts)].filter((count) => (count * 100) % total);
  let best = { off: Infinity, error: Infinity, shares: counts.map(() => 0) };
  for (let ups = 0; ups < 2 ** kinds.length; ups += 1) {
    const shares = counts.map((count) => Math.floor(exact(count)) + (kinds.includes(count) && (ups >> kinds.indexOf(count)) & 1 ? 1 : 0));
    // More votes never show the smaller number.
    if (counts.some((a, i) => counts.some((b, j) => a > b && shares[i] < shares[j]))) continue;
    const sum = shares.reduce((a, b) => a + b, 0);
    // The nearest to 100, a half counted against going over it; then the nearest to the true shares, the bigger answer first.
    const off = Math.abs(sum - 100) + (sum > 100 ? 0.5 : 0);
    const error = shares.reduce((a, share, i) => a + (share - exact(counts[i])) ** 2 - share * counts[i] * 1e-9, 0);
    if (off < best.off || (off === best.off && error < best.error)) best = { off, error, shares };
  }
  return best.shares;
}
