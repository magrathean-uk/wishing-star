// The stress test's report (soak.ts): what it keeps, where it goes on its tour, and how it judges a run. No browser
// here, so the tests can read it.

export interface Sample {
  min: number;
  fps: number;
  /** the game's own count of the pictures it holds; Safari tells nothing about the whole page */
  artMB: number;
  textures: number;
  geometries: number;
}

export interface Report {
  build: string;
  device: string;
  started: string;
  minutes: number;
  /** milliseconds with the game on screen */
  ran: number;
  done: boolean;
  /** minute marks at which the page came back without having finished */
  restarts: number[];
  stuck: number;
  frames: number;
  hitches: number;
  worst: number;
  worstLoad: number;
  freezes: number;
  frozen: string[];
  lost: number;
  errorCount: number;
  errors: string[];
  saves: number;
  /** the longest time in seconds, in a game, without a new save */
  saveGap: number;
  areas: string[];
  samples: Sample[];
}

export function newReport(minutes: number, device: string, build: string): Report {
  return {
    build,
    device,
    started: new Date().toISOString(),
    minutes,
    ran: 0,
    done: false,
    restarts: [],
    stuck: 0,
    frames: 0,
    hitches: 0,
    worst: 0,
    worstLoad: 0,
    freezes: 0,
    frozen: [],
    lost: 0,
    errorCount: 0,
    errors: [],
    saves: 0,
    saveGap: 0,
    areas: [],
    samples: [],
  };
}

export function resumeReport(r: Report): Report {
  r.restarts.push(Math.round(r.ran / 60000));
  return r;
}

/**
 * The stops of the tour, by place name: an outdoor place, then the next indoor or underground area, so that rooms are
 * built and thrown away over and over. The first area given is the island.
 */
export function tour(areas: Record<string, { places: Record<string, unknown> }>): string[] {
  const [outside = [], ...inside] = Object.values(areas).map((a) => Object.keys(a.places));
  const rooms = inside.filter((p) => p.length).map((p) => p[0]!);
  const stops: string[] = [];
  for (let i = 0; i < Math.max(outside.length, rooms.length); i++) {
    if (outside.length) stops.push(outside[i % outside.length]!);
    if (rooms.length) stops.push(rooms[i % rooms.length]!);
  }
  return stops;
}

const median = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

/**
 * Whether something kept growing: the last quarter of the run against the second (the first is filling up). The tour
 * goes round many times in two hours, so both quarters have seen the same places.
 */
function growth(samples: Sample[], key: 'artMB' | 'textures' | 'geometries'): number {
  if (samples.length < 20) return 0;
  const q = Math.floor(samples.length / 4);
  const early = median(samples.slice(q, 2 * q).map((s) => s[key]));
  const late = median(samples.slice(-q).map((s) => s[key]));
  return early > 0 ? (late - early) / early : 0;
}

export function verdict(r: Report): { pass: boolean; problems: string[] } {
  const problems: string[] = [];
  if (r.restarts.length)
    problems.push(`the page restarted ${r.restarts.length} times (minute ${r.restarts.join(', ')})`);
  if (r.freezes) problems.push(`${r.freezes} freezes over 1 second`);
  if (r.errorCount) problems.push(`${r.errorCount} errors`);
  if (r.lost) problems.push(`the graphics were lost ${r.lost} times`);
  if (r.saveGap > 300) problems.push(`${r.saveGap} seconds without a save`);
  for (const [key, label] of [
    ['artMB', 'picture memory'],
    ['textures', 'textures'],
    ['geometries', 'shapes'],
  ] as const) {
    const g = growth(r.samples, key);
    if (g > 0.25) problems.push(`${label} grew by ${Math.round(g * 100)}% and may be leaking`);
  }
  return { pass: problems.length === 0, problems };
}

export function summary(r: Report): string {
  const v = verdict(r);
  const minutes = r.ran / 60000;
  const fps = r.ran ? r.frames / (r.ran / 1000) : 0;
  const last = r.samples.at(-1);
  return [
    `${r.done ? (v.pass ? 'PASS' : 'PROBLEMS') : 'NOT FINISHED'}: ${minutes.toFixed(1)} of ${r.minutes} minutes`,
    ...v.problems.map((p) => `- ${p}`),
    '',
    `started ${r.started}, build ${r.build}`,
    `frames a second ${fps.toFixed(1)}; worst wait ${r.worst} ms playing, ${r.worstLoad} ms loading a place`,
    `waits over 100 ms: ${r.hitches}; freezes over 1 s: ${r.freezes}`,
    `restarts ${r.restarts.length}, stuck ${r.stuck}, errors ${r.errorCount}, graphics lost ${r.lost}`,
    `saves ${r.saves}, longest time without one ${r.saveGap} s`,
    `areas visited ${r.areas.length}`,
    last ? `at the end: ${last.textures} textures, ${last.geometries} shapes held by the 3D view` : '',
    ...r.frozen,
    ...r.errors,
    '',
    r.device,
  ].join('\n');
}
