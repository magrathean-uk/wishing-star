// Walking sounds may be more specific than the material used for prints.
export function stepSound(tile: string, surface: string, softFloor = false): string {
  if (softFloor) return 'step_carpet';
  if (surface === 'snow') return 'step_snow';
  if (tile === 'd') return 'step_leaf';
  if (tile === 'p' || tile === 'a' || tile === 'o') return 'step_gravel';
  return 'step_' + surface;
}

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
