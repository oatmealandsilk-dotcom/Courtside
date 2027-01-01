/**
 * Who's in, in words, you first: "You’re in", "Sam is in", "You and Sam are
 * in", "Sam and 2 others are in". With `roomy` (a line of its own) three are
 * named: "Sam, Marcus and Priya are in". People this account is not shown
 * (hiddenJoins) are counted, never named: "2 players in" when none can be.
 */
export function whoIsIn(people: { id: string; name: string }[], total: number, me: string | null, roomy = false): string {
  if (!total) return 'No one in yet';
  if (!people.length) return `${total} ${total === 1 ? 'player' : 'players'} in`;
  const ordered = [...people].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : 0));
  const word = (u: { id: string; name: string }) => (u.id === me ? 'You' : u.name.split(' ')[0]);
  const others = total - 1;
  if (!others) return ordered[0].id === me ? 'You’re in' : `${word(ordered[0])} is in`;
  if (others === 1 && ordered.length === 2) return `${word(ordered[0])} and ${word(ordered[1])} are in`;
  if (roomy && others === 2 && ordered.length === 3) return `${word(ordered[0])}, ${word(ordered[1])} and ${word(ordered[2])} are in`;
  return `${word(ordered[0])} and ${others} ${others === 1 ? 'other' : 'others'} are in`;
}
