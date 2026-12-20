// Foley data: which recordings go into the audio sprite (CLIPS) and how each game sound is built from them (PLAN).
// Pure data and no browser or Vite imports, so tools/music/foley.ts (Node) builds the sprite from the same table
// the game plays from. Edit here, then run `node tools/music/foley.ts` to rebuild foley.mp3 and foleyIndex.json.
//
// All sources are CC0 (Kenney Impact Sounds, Kenney RPG Audio, TinyWorlds OGA Footsteps), staged under art/src/foley/.

/** sample rate of the sprite: mono, so 32 kHz keeps it compact and a warm 16 kHz top end */
export const SPRITE_RATE = 32000;
/** silence before the first clip and between clips (seconds): room for decoder delay differences */
export const LEAD = 0.12;
export const GAP = 0.16;
/** the player starts a hair before a clip and keeps listening a little after it (seconds) */
export const PRE = 0.012;
export const POST = 0.06;

/** One recording as it goes into the sprite. Times are seconds of the source file. */
export interface ClipDef {
  id: string;
  /** path under art/src/foley/ */
  src: string;
  /** loudest 120 ms window, dB re full scale, after conditioning: the same yardstick as the ZzFX recipes */
  db: number;
  from?: number;
  to?: number;
  /** resample factor: 0.85 is slower and lower, 1.15 faster and higher (makes a new take from one file) */
  rate?: number;
  /** high-pass and low-pass corner (Hz) */
  hp?: number;
  lp?: number;
  /** longest the clip may run after its first hit (seconds); the quiet tail is trimmed anyway */
  max?: number;
  /** tail threshold under the clip's peak (dB), default -46 */
  tail?: number;
  /** fade-out length (ms), default 25 */
  fade?: number;
}

const I = 'impact-sounds/';
const O = 'oga-footsteps/';
const R = 'rpg-audio/';
const c = (id: string, src: string, db: number, o: Partial<ClipDef> = {}): ClipDef => ({ id, src, db, ...o });
/** a numbered family: step.wood.1, step.wood.2... */
const fam = (id: string, files: string[], db: number, o: Partial<ClipDef> = {}): ClipDef[] =>
  files.map((f, i) => c(`${id}.${i + 1}`, f, db, o));

// Footsteps: warm (the sources are bright), short and sitting about where the old synth steps did, -26 dB.
const STEP = { hp: 70, lp: 9500, max: 0.42, tail: -48, fade: 18 };
export const CLIPS: ClipDef[] = [
  ...fam(
    'step.grass',
    [0, 1, 2, 3].map((n) => `${I}footstep_grass_00${n}.ogg`),
    -26,
    { ...STEP, lp: 8500 },
  ),
  c('step.leaf.1', `${O}leaves01.ogg`, -28, { ...STEP, lp: 8000 }),
  c('step.leaf.2', `${O}leaves02.ogg`, -28, { ...STEP, lp: 7500, max: 0.34 }),
  c('step.gravel.1', `${O}gravel.ogg`, -27, { ...STEP, max: 0.5 }),
  c('step.gravel.2', `${O}gravel.ogg`, -27, { ...STEP, rate: 1.13, hp: 160, max: 0.34 }),
  c('step.gravel.3', `${O}gravel.ogg`, -27, { ...STEP, rate: 0.86, lp: 6500, max: 0.5 }),
  ...fam(
    'step.wood',
    [0, 1, 2, 3].map((n) => `${I}footstep_wood_00${n}.ogg`),
    -26,
    { ...STEP, max: 0.26 },
  ),
  ...fam(
    'step.wood.o',
    [1, 2, 3].map((n) => `${O}wood0${n}.ogg`),
    -26,
    { ...STEP, max: 0.3 },
  ).map((d, i) => ({
    ...d,
    id: `step.wood.${i + 5}`,
  })),
  ...fam(
    'step.stone',
    [0, 1, 2, 3].map((n) => `${I}footstep_concrete_00${n}.ogg`),
    -26,
    { ...STEP, max: 0.2 },
  ),
  c('step.stone.5', `${O}stone01.ogg`, -26, { ...STEP, max: 0.3 }),
  ...fam(
    'step.snow',
    [0, 1, 2, 3].map((n) => `${I}footstep_snow_00${n}.ogg`),
    -24,
    { ...STEP, lp: 10500, max: 0.37 },
  ),
  c('step.mud.1', `${O}mud02.ogg`, -26, { ...STEP, lp: 7000, max: 0.3 }),
  c('step.mud.2', `${O}mud02.ogg`, -26, { ...STEP, rate: 0.84, lp: 4500, max: 0.34 }),
  c('step.mud.3', `${O}mud02.ogg`, -26, { ...STEP, rate: 1.15, lp: 6000, max: 0.26 }),
  c('step.soft.1', `${I}footstep_carpet_000.ogg`, -27, { ...STEP, lp: 4200, max: 0.15 }),
  c('step.soft.2', `${I}footstep_carpet_002.ogg`, -27, { ...STEP, lp: 4200, max: 0.15 }),

  // Hits: tools on trees, rock and wood, things set down and knocked.
  c('hit.chop', `${R}chop.ogg`, -17, { hp: 60, lp: 10000, max: 0.3 }),
  c('hit.wood.1', `${I}impactWood_medium_000.ogg`, -19, { hp: 50, lp: 9000, max: 0.32 }),
  c('hit.wood.2', `${I}impactWood_medium_001.ogg`, -19, { hp: 50, lp: 9000, max: 0.32 }),
  c('hit.wood.l1', `${I}impactWood_light_000.ogg`, -21, { hp: 80, lp: 9500, max: 0.26 }),
  c('hit.wood.l2', `${I}impactWood_light_001.ogg`, -21, { hp: 80, lp: 9500, max: 0.26 }),
  c('hit.mine.1', `${I}impactMining_000.ogg`, -18, { hp: 60, lp: 10000, max: 0.7, tail: -42 }),
  c('hit.mine.2', `${I}impactMining_001.ogg`, -18, { hp: 60, lp: 10000, max: 0.7, tail: -42 }),
  c('hit.metal.1', `${I}impactMetal_light_000.ogg`, -22, { hp: 200, lp: 11000, max: 0.35 }),
  c('hit.metal.2', `${I}impactMetal_light_001.ogg`, -22, { hp: 200, lp: 11000, max: 0.25 }),
  c('hit.plank.1', `${I}impactPlank_medium_000.ogg`, -20, { hp: 45, lp: 8500, max: 0.5, tail: -40 }),
  c('hit.plank.2', `${I}impactPlank_medium_001.ogg`, -20, { hp: 45, lp: 8500, max: 0.5, tail: -40 }),
  c('hit.soft.1', `${I}impactSoft_medium_000.ogg`, -21, { hp: 45, lp: 7000 }),
  c('hit.soft.2', `${I}impactSoft_medium_001.ogg`, -21, { hp: 45, lp: 7000 }),

  // Air: swings, throws and arrows.
  c('air.slice.1', `${R}knifeSlice.ogg`, -26, { hp: 300, lp: 6500, tail: -36, fade: 60 }),
  c('air.slice.2', `${R}knifeSlice2.ogg`, -26, { hp: 300, lp: 6500, tail: -36, fade: 60 }),
  c('air.draw.1', `${R}drawKnife1.ogg`, -28, { hp: 250, lp: 6000, tail: -34, fade: 60 }),
  c('air.draw.2', `${R}drawKnife2.ogg`, -28, { hp: 250, lp: 6000, tail: -34, fade: 60 }),

  // Doors, chests and latches.
  c('door.open.1', `${R}doorOpen_1.ogg`, -22, { hp: 50, lp: 9000, max: 0.8, tail: -40, fade: 80 }),
  c('door.open.2', `${R}doorOpen_2.ogg`, -22, { hp: 50, lp: 9000, max: 0.95, tail: -40, fade: 80 }),
  c('door.close.1', `${R}doorClose_1.ogg`, -22, { hp: 50, lp: 9000, max: 0.6, tail: -40, fade: 60 }),
  c('door.close.2', `${R}doorClose_2.ogg`, -22, { hp: 50, lp: 9000, max: 0.6, tail: -40, fade: 60 }),
  c('creak.1', `${R}creak1.ogg`, -26, { hp: 90, lp: 7000, tail: -36, fade: 80 }),
  c('creak.2', `${R}creak2.ogg`, -26, { hp: 90, lp: 7000, tail: -36, max: 0.6, fade: 80 }),
  c('metal.latch', `${R}metalLatch.ogg`, -22, { hp: 120, lp: 9500 }),
  c('metal.click', `${R}metalClick.ogg`, -24, { hp: 150, lp: 9500, max: 0.2 }),

  // Books and paper, cloth and leather, coins.
  c('book.open', `${R}bookOpen.ogg`, -22, { hp: 80, lp: 8500 }),
  c('book.close', `${R}bookClose.ogg`, -22, { hp: 60, lp: 8500 }),
  c('book.flip.1', `${R}bookFlip1.ogg`, -26, { hp: 100, lp: 8500, from: 0.42 }),
  c('book.flip.2', `${R}bookFlip2.ogg`, -26, { hp: 100, lp: 8500 }),
  c('book.flip.3', `${R}bookFlip3.ogg`, -25, { hp: 100, lp: 8500 }),
  c('cloth.1', `${R}cloth1.ogg`, -27, { hp: 120, lp: 8000, max: 0.5, tail: -36 }),
  c('cloth.2', `${R}cloth2.ogg`, -27, { hp: 120, lp: 8000, max: 0.4, tail: -36 }),
  c('cloth.3', `${R}cloth3.ogg`, -27, { hp: 120, lp: 8000, max: 0.4, tail: -36 }),
  c('leather.drop', `${R}dropLeather.ogg`, -22, { hp: 60, lp: 7500, max: 0.35 }),
  c('belt.handle', `${R}beltHandle1.ogg`, -24, { hp: 100, lp: 9000 }),
  c('coin.1', `${R}handleCoins2.ogg`, -20, { hp: 250, lp: 11000, tail: -40 }),
  c('coin.pile', `${R}handleCoins.ogg`, -22, { hp: 250, lp: 11000, max: 0.7, tail: -40 }),
];

/**
 * One layer of a take. `c` is a clip, `synth` an old ZzFX recipe (true: the sound's own) kept underneath so musical
 * cues keep their pitch and a recording never has to carry a melody. `g` is gain, `at` the delay in seconds and `r`
 * a playback-rate multiplier.
 */
export interface Layer {
  c?: string;
  synth?: string | true;
  g?: number;
  at?: number;
  r?: number;
}

export interface Recipe {
  /** alternatives: one is played per call, never the one before it */
  takes: Layer[][];
  /** level of the whole recipe */
  vol?: number;
  /** random pitch spread of the layers, as a fraction (default 0.045) */
  jitter?: number;
  /** random stereo wobble added to the pan the caller asked for (feet, small things) */
  spread?: number;
  /** darker with distance: the caller's volume doubles as how far away it happened */
  dist?: boolean;
  /** reverb send multiplier (default 1) */
  room?: number;
  /** how far the music and ambience dip under it (0..1) and for how long (seconds) */
  weight?: number;
  hold?: number;
}

const L = (c: string, g = 1, at = 0, r = 1): Layer => ({ c, g, at, r });
const S = (g: number, at = 0, synth: string | true = true): Layer => ({ synth, g, at });
const steps = (ids: string[], extra: Layer[][] = []): Layer[][] => [...ids.map((i) => [L(i)]), ...extra];
const step = (o: Partial<Recipe> & { takes: Layer[][] }): Recipe => ({ vol: 1, spread: 0.06, room: 0.8, ...o });

export const PLAN: Record<string, Recipe> = {
  // Footsteps: each ground has its own pool of takes, some of them two recordings layered for a crunchier step.
  step_grass: step({
    takes: steps(
      ['step.grass.1', 'step.grass.2', 'step.grass.3', 'step.grass.4'],
      [
        [L('step.grass.1', 1, 0, 0.94), L('step.leaf.1', 0.4, 0.004, 1.1)],
        [L('step.grass.3', 1, 0, 1.06), L('step.leaf.2', 0.3, 0.006)],
        [L('step.grass.4', 0.9, 0, 0.92), L('step.soft.1', 0.5)],
      ],
    ),
  }),
  step_leaf: step({
    takes: steps(['step.leaf.1', 'step.leaf.2'], [[L('step.leaf.1', 0.8, 0, 0.9), L('step.leaf.2', 0.5, 0.01, 1.1)]]),
  }),
  step_sand: step({
    takes: steps(
      ['step.gravel.1', 'step.gravel.2', 'step.gravel.3'],
      [
        [L('step.gravel.1', 0.8, 0, 0.95), L('step.soft.2', 0.4)],
        [L('step.gravel.2', 0.9, 0, 0.92), L('step.gravel.3', 0.5, 0.012, 1.08)],
      ],
    ),
  }),
  step_gravel: step({ takes: steps(['step.gravel.1', 'step.gravel.2', 'step.gravel.3']), vol: 1.1 }),
  step_wood: step({
    takes: steps([
      'step.wood.1',
      'step.wood.2',
      'step.wood.3',
      'step.wood.4',
      'step.wood.5',
      'step.wood.6',
      'step.wood.7',
    ]),
    room: 1.1,
  }),
  step_stone: step({
    takes: steps(['step.stone.1', 'step.stone.2', 'step.stone.3', 'step.stone.4', 'step.stone.5']),
    room: 1.2,
  }),
  step_snow: step({
    takes: steps(
      ['step.snow.1', 'step.snow.2', 'step.snow.3', 'step.snow.4'],
      [
        [L('step.snow.2', 0.9, 0, 0.9), L('step.soft.1', 0.35)],
        [L('step.snow.4', 0.9, 0, 1.08), L('step.snow.1', 0.4, 0.014, 0.88)],
      ],
    ),
    room: 0.5,
  }),
  step_mud: step({
    takes: steps(['step.mud.1', 'step.mud.2', 'step.mud.3'], [[L('step.mud.1', 0.9, 0, 0.92), L('step.soft.2', 0.6)]]),
  }),
  step_carpet: step({ takes: steps(['step.soft.1', 'step.soft.2']), vol: 1.2 }),

  // Work: tools and gathering. Recordings carry the contact, the old synth stays under where it adds pitch.
  swing: {
    takes: [
      [L('air.slice.1')],
      [L('air.slice.2', 1.1)],
      [L('air.draw.1', 1.3, 0, 1.1)],
      [L('air.slice.1', 0.9, 0, 1.12), L('air.draw.2', 0.8, 0, 1.2)],
    ],
    vol: 0.85,
    jitter: 0.07,
    dist: true,
    room: 0.6,
  },
  chop: {
    takes: [
      [L('hit.chop'), L('hit.wood.1', 0.45, 0.012)],
      [L('hit.chop', 1, 0, 0.94), L('hit.wood.l1', 0.55, 0.01)],
      [L('hit.chop', 0.95, 0, 1.07), L('hit.wood.2', 0.4, 0.014), L('cloth.2', 0.25, 0.05)],
    ],
    dist: true,
    weight: 0.08,
    hold: 0.2,
  },
  mine: {
    takes: [
      [L('hit.mine.1'), L('hit.metal.1', 0.5, 0.004)],
      [L('hit.mine.2'), L('hit.metal.2', 0.45, 0.004)],
      [L('hit.mine.1', 1, 0, 0.94), L('hit.metal.2', 0.4, 0.008, 0.88)],
      [L('hit.mine.2', 1, 0, 1.06), L('hit.metal.1', 0.35, 0.006, 1.2)],
    ],
    dist: true,
    room: 1.3,
    weight: 0.1,
    hold: 0.25,
  },
  hit: {
    takes: [
      [L('hit.soft.1'), L('hit.wood.l1', 0.45, 0.002)],
      [L('hit.soft.2'), L('hit.plank.1', 0.3, 0.004, 1.2)],
      [L('hit.soft.1', 1, 0, 0.9), L('hit.wood.l2', 0.4, 0.003)],
    ],
    dist: true,
    weight: 0.1,
    hold: 0.18,
  },
  dig: {
    takes: [
      [L('step.gravel.1', 0.9, 0, 0.8), L('hit.soft.1', 0.6)],
      [L('step.mud.1', 1, 0, 0.9), L('hit.soft.2', 0.5)],
      [L('step.gravel.3', 0.9, 0, 0.95), L('cloth.3', 0.3, 0.05)],
    ],
    dist: true,
  },
  plant: {
    takes: [
      [L('hit.soft.1', 0.8, 0, 0.85), L('step.mud.2', 0.8)],
      [L('step.mud.1', 0.9, 0, 1.1), L('cloth.1', 0.4, 0.02)],
    ],
    dist: true,
  },
  rustle: {
    takes: [
      [L('step.leaf.1', 0.9)],
      [L('step.leaf.2', 0.9)],
      [L('cloth.1', 0.8), L('step.leaf.1', 0.5, 0.02, 1.15)],
      [L('step.leaf.2', 0.7, 0, 1.1), L('cloth.3', 0.5, 0.03)],
    ],
    dist: true,
    jitter: 0.08,
  },
  pickup: {
    takes: [
      [L('cloth.1'), S(0.5, 0.01)],
      [L('cloth.2', 1.1), S(0.5, 0.01)],
      [L('cloth.3', 1.1), L('belt.handle', 0.3, 0.05), S(0.5, 0.01)],
    ],
    dist: true,
  },
  place: {
    takes: [
      [L('hit.wood.l1', 1.1), L('leather.drop', 0.5, 0.004)],
      [L('hit.plank.1', 0.7, 0, 1.1), L('hit.soft.1', 0.5)],
      [L('hit.wood.l2', 1, 0, 0.9), L('cloth.2', 0.4, 0.02)],
    ],
    dist: true,
    weight: 0.06,
    hold: 0.15,
  },
  build: {
    takes: [
      [L('hit.plank.1'), L('hit.chop', 0.6, 0.17, 1.06), L('hit.wood.1', 0.8, 0.3, 0.95)],
      [
        L('hit.plank.2', 1, 0, 0.95),
        L('hit.wood.2', 0.8, 0.15),
        L('hit.chop', 0.55, 0.3, 0.92),
        L('metal.click', 0.4, 0.46),
      ],
    ],
    dist: true,
    weight: 0.2,
    hold: 0.7,
  },
  craft: {
    takes: [
      [L('air.draw.1', 1.4), L('metal.click', 0.55, 0.15), S(0.35, 0.16)],
      [L('air.draw.2', 1.4), L('hit.metal.2', 0.4, 0.17), S(0.35, 0.16)],
    ],
  },
  thunk: {
    takes: [
      [L('hit.wood.l2', 1, 0, 0.82), S(0.3)],
      [L('hit.wood.l1', 1, 0, 0.78), S(0.3)],
    ],
    dist: true,
  },
  bonk: {
    takes: [
      [L('hit.wood.1', 1, 0, 0.8), S(0.3)],
      [L('hit.wood.2', 1, 0, 0.85), S(0.3)],
    ],
    dist: true,
    weight: 0.08,
    hold: 0.2,
  },
  thump: { takes: [[L('hit.plank.1', 1, 0, 0.8), L('hit.soft.1', 0.7, 0, 0.6), S(0.5)]], weight: 0.12, hold: 0.3 },
  stomp: {
    takes: [[L('hit.plank.2', 1, 0, 0.62), L('hit.soft.2', 0.8, 0, 0.5), S(0.55)]],
    weight: 0.28,
    hold: 0.5,
    room: 1.3,
  },
  boom: { takes: [[L('hit.plank.1', 0.8, 0, 0.45), S(1)]], weight: 0.3, hold: 0.7, room: 1.4 },
  clang: {
    takes: [
      [L('hit.metal.1', 1.1), S(0.35)],
      [L('hit.metal.2', 1.2, 0, 0.9), S(0.35)],
    ],
    dist: true,
  },
  shield: { takes: [[L('hit.metal.2', 0.9, 0, 1.3), S(0.6)]], dist: true },
  arrow: { takes: [[L('air.slice.2', 0.9, 0, 1.5), S(0.5)]], dist: true, jitter: 0.08 },
  throw: {
    takes: [
      [L('air.slice.1', 1, 0, 1.15), S(0.3)],
      [L('air.draw.1', 1.2, 0, 1.3), S(0.3)],
    ],
    dist: true,
  },
  whoosh: { takes: [[L('air.slice.2', 1.1, 0, 0.72), S(0.55)]], dist: true },
  hop: { takes: [[L('cloth.3', 0.6), S(0.6)]], dist: true },

  // Doors, chests, books, pockets.
  door: {
    takes: [
      [L('door.open.1'), L('door.close.1', 0.7, 0.66)],
      [L('door.open.2', 1), L('door.close.2', 0.7, 0.78)],
    ],
    weight: 0.22,
    hold: 1,
    room: 1.1,
  },
  chest: {
    takes: [
      [L('creak.1', 0.9), L('metal.latch', 0.7, 0.3), L('hit.wood.1', 0.6, 0.34), S(0.55, 0.32)],
      [L('creak.2', 0.9), L('metal.latch', 0.7, 0.4), L('hit.wood.2', 0.6, 0.44), S(0.55, 0.42)],
    ],
    weight: 0.18,
    hold: 0.8,
    room: 1.1,
  },
  open: {
    takes: [
      [L('book.open'), L('book.flip.3', 0.5, 0.07), S(0.35)],
      [L('book.open', 1, 0, 0.95), L('book.flip.2', 0.4, 0.08), S(0.35)],
    ],
    room: 0.7,
  },
  close: {
    takes: [
      [L('book.close'), S(0.3)],
      [L('book.close', 1, 0, 1.06), S(0.3)],
    ],
    room: 0.7,
  },
  flip: { takes: [[L('book.flip.1')], [L('book.flip.2')], [L('book.flip.3')]], room: 0.6 },
  sticker: {
    takes: [
      [L('book.flip.3', 0.9), S(0.6)],
      [L('book.flip.2', 0.8), S(0.6)],
    ],
  },
  give: {
    takes: [
      [L('cloth.2', 0.8), L('coin.1', 0.6, 0.05), S(0.5)],
      [L('cloth.3', 0.8), L('belt.handle', 0.35, 0.03), L('coin.1', 0.5, 0.07, 0.94), S(0.5)],
    ],
  },
  grab: {
    takes: [
      [L('cloth.3', 0.9), L('belt.handle', 0.3, 0.02), S(0.4)],
      [L('cloth.2', 0.9), S(0.4)],
    ],
    dist: true,
  },
  lean: { takes: [[L('cloth.2', 0.6), S(0.5)]], dist: true },
  equip: {
    takes: [
      [L('belt.handle'), L('metal.click', 0.6, 0.12), S(0.35)],
      [L('belt.handle', 1, 0, 0.94), L('metal.latch', 0.4, 0.14), S(0.35)],
    ],
  },
  upgrade: {
    takes: [[L('hit.metal.1', 0.9, 0, 0.75), L('metal.latch', 0.5, 0.1), S(1)]],
    weight: 0.15,
    hold: 0.6,
    room: 1.1,
  },
  coin: {
    takes: [
      [L('coin.1'), S(0.6)],
      [L('coin.1', 0.9, 0, 1.08), S(0.6)],
      [L('coin.1', 1, 0, 0.93), S(0.6)],
    ],
    jitter: 0.03,
    room: 0.6,
  },
  cloth: { takes: [[L('cloth.1')], [L('cloth.2')], [L('cloth.3')]] },
  creak: { takes: [[L('creak.1')], [L('creak.2')]], room: 1.2 },
  latch: { takes: [[L('metal.latch')], [L('metal.click')]] },
};

/** New ids that have no ZzFX recipe of their own: what plays if the sprite is not (yet) decoded. */
export const FALLBACK: Record<string, string> = {
  step_carpet: 'step_wood',
  step_gravel: 'step_sand',
  step_leaf: 'step_grass',
  flip: 'tick',
  cloth: 'pickup',
  creak: 'groan',
  latch: 'gate',
};

/** The sound bed (ambience.ts) to the kind of room it is in: how much reverb the foley gets. */
export const ROOMS: Record<string, number> = { open: 0.05, room: 0.13, hall: 0.2, cave: 0.3 };
export function roomOf(bed: string): string {
  if (bed.endsWith('_night')) bed = bed.slice(0, -6);
  if (bed === 'mine') return 'cave';
  if (bed === 'hall' || bed === 'cafe') return 'hall';
  if (bed === 'hearth' || bed === 'room') return 'room';
  return 'open';
}

/** Every clip the plan names exists in the table (checked by tests/foley.test.ts). */
export function clipsUsed(): string[] {
  const out = new Set<string>();
  for (const r of Object.values(PLAN)) for (const t of r.takes) for (const l of t) if (l.c) out.add(l.c);
  return [...out];
}
