// The only pre-rendered compositions are the original pictures supplied
// with a new game. An album with different people is always staged live.
export const starters: readonly string[] = ['ellie', 'koala', 'bluey', 'bing', 'flop', 'peppa'];

export function starterPrint(ids: readonly string[], winter: boolean, hashes: string): string | undefined {
  if (ids.length !== 2 || ids[1] !== 'mum') return;
  const hero = starters.indexOf(ids[0]!);
  if (hero < 0 || !/^[a-f0-9]{12}( [a-f0-9]{12}){11}$/.test(hashes)) return;
  const index = hero * 2 + Number(winter);
  return 'assets/print-' + index + '-' + hashes.split(' ')[index] + '.webp';
}
