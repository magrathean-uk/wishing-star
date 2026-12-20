// Terrain letters match src/core/grid.ts. Paths collect snow, sand and decking do not.
const steps: Record<string, string> = {
  s: 'sand',
  a: 'sand',
  p: 'sand',
  k: 'stone',
  t: 'stone',
  e: 'stone',
  f: 'wood',
  b: 'wood',
  m: 'mud',
};
export function footing(tile: string, winter: boolean): string {
  const sound = steps[tile] ?? 'grass';
  return winter && (sound === 'grass' || tile === 'p') ? 'snow' : sound;
}
