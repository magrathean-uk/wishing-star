// Foley data: which recordings go into the audio sprite (CLIPS) and how each game sound is built from them (PLAN).
// Pure data and no browser or Vite imports, so tools/music/foley.ts (Node) builds the sprite from the same table
// the game plays from. Edit here, then run `node tools/music/foley.ts` to rebuild foley.mp3 and foleyIndex.json.
//
// Original recordings are CC0 (Kenney Impact Sounds, Kenney RPG Audio, TinyWorlds OGA Footsteps), staged under art/src/foley/.

/** sample rate of the sprite: 48 kHz mono for positional playback */
export const SPRITE_RATE = 48000;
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
  c('belt.handle', `${R}beltHandle1.ogg`, -27, { hp: 100, lp: 2800 }),
  c('coin.1', `${R}handleCoins2.ogg`, -20, { hp: 250, lp: 11000, tail: -40 }),
  c('coin.pile', `${R}handleCoins.ogg`, -22, { hp: 250, lp: 11000, max: 0.7, tail: -40 }),
  // Original Sound effects, cut and filtered at native rate.
  c('puppy', 'sound/puppy.flac', -24, { max: 1.65, fade: 65 }),
  c('lamb', 'sound/lamb.flac', -24, { max: 1.65, fade: 65 }),
  c('cow', 'sound/cow.flac', -24, { max: 1.65, fade: 65 }),
  c('mouse', 'sound/mouse.flac', -28, { max: 1.65, fade: 65 }),
  c('cat', 'sound/cat.flac', -24, { max: 1.65, fade: 65 }),
  c('bee', 'sound/bee.flac', -28, { max: 1.65, fade: 65 }),
  c('whistle', 'sound/whistle.flac', -28, { max: 1.65, fade: 65 }),
  c('roll', 'sound/roll.flac', -24, { max: 1.65, fade: 65 }),
  c('button', 'sound/button.flac', -31, { max: 1.65, fade: 65 }),
  c('hen', 'sound/hen.flac', -24, { max: 1.65, fade: 65 }),
  c('pig', 'sound/pig.flac', -24, { max: 1.65, fade: 65 }),
  c('duck', 'sound/duck.flac', -24, { max: 1.65, fade: 65 }),
  c('bird', 'sound/bird.flac', -28, { max: 1.65, fade: 65 }),
  c('tap', 'sound/tap.flac', -30, { max: 1.65, fade: 65 }),
  c('knock', 'sound/knock.flac', -28, { max: 1.65, fade: 65 }),
  c('cork', 'sound/cork.flac', -26, { max: 1.65, fade: 65 }),
  c('brass', 'sound/brass.flac', -27, { max: 1.65, fade: 65 }),
  c('star', 'sound/star.flac', -26, { max: 1.65, fade: 65 }),
  c('glint', 'sound/glint.flac', -27, { max: 1.65, fade: 65 }),
  c('bounce', 'sound/bounce.flac', -25, { max: 1.65, fade: 65 }),
  c('confetti', 'sound/confetti.flac', -24, { max: 1.65, fade: 65 }),
  c('water', 'sound/water.flac', -25, { max: 1.65, fade: 65 }),
  c('drop', 'sound/drop.flac', -25, { max: 1.65, fade: 65 }),
  c('cast', 'sound/cast.flac', -25, { max: 1.65, fade: 65 }),
  c('crunch', 'sound/crunch.flac', -25, { max: 1.65, fade: 65 }),
  c('mud', 'sound/mud.flac', -25, { max: 1.65, fade: 65 }),
  c('pour', 'sound/pour.flac', -25, { max: 1.65, fade: 65 }),
  c('soil', 'sound/soil.flac', -25, { max: 1.65, fade: 65 }),
  c('padded', 'sound/padded.flac', -25, { max: 1.65, fade: 65 }),
  c('puff', 'sound/puff.flac', -25, { max: 1.65, fade: 65 }),
  c('grunt', 'sound/grunt.flac', -25, { max: 1.65, fade: 65 }),
  c('steam', 'sound/steam.flac', -25, { max: 1.65, fade: 65 }),
  c('chuckle', 'sound/chuckle.flac', -25, { max: 1.65, fade: 65 }),
];

/** Recording, gain, onset delay in seconds and playback rate. */
export interface Layer {
  c: string;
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
const cue = (clip: string, gain = 1, rate = 1): Recipe => ({ takes: [[L(clip, gain, 0, rate)]] });
const layered = (...layers: Layer[]): Recipe => ({ takes: [layers] });
const steps = (ids: string[], extra: Layer[][] = []): Layer[][] => [...ids.map((i) => [L(i)]), ...extra];
const step = (o: Partial<Recipe> & { takes: Layer[][] }): Recipe => ({ vol: 1, spread: 0.06, room: 0.8, ...o });

export const PLAN: Record<string, Recipe> = {
  // Keep repeated menu and dialogue feedback short and low in the mix.
  talk: cue('tap', 0.58, 1.25),
  tick: cue('button', 0.72),
  pick: { takes: [[L('knock', 0.8)], [L('button', 1.1, 0, 0.91)]] },
  nope: cue('knock', 0.95, 0.68),
  pop: cue('cork'),
  newpop: cue('cork', 0.9, 1.18),
  puff: cue('puff'),
  save: layered(L('book.flip.3', 0.6), L('metal.click', 0.55, 0.08)),
  emote: cue('bounce', 0.8, 1.2),
  heart: layered(L('padded', 0.55), L('glint', 0.7, 0.08, 0.8)),
  shard: layered(L('star'), L('glint', 0.7, 0.44)),
  quest: layered(L('brass'), L('star', 0.85, 0.12, 0.8)),
  step: cue('brass', 0.78),
  fanfare: layered(L('confetti', 0.65), L('star', 1, 0.1)),
  found: layered(L('cork', 0.65), L('glint', 1, 0.1)),
  gem: cue('glint'),
  sparkle: cue('star', 0.75, 1.22),
  bell: { ...cue('brass', 0.85, 0.9), jitter: 0 },
  chime: cue('glint', 0.85, 0.89),
  glow: cue('star', 0.68, 0.64),
  twinkle: cue('glint', 0.68, 1.21),
  away: cue('air.draw.1', 0.7, 0.74),
  burst: cue('confetti'),
  blink: cue('cork', 0.7, 1.4),
  ouch: cue('grunt', 0.85, 1.16),
  hiss: cue('steam', 0.65),
  groan: cue('grunt', 1, 0.69),
  rattle: cue('roll', 0.9, 1.38),
  skitter: layered(L('step.leaf.2', 0.7), L('step.gravel.2', 0.5, 0.07, 1.3)),
  smelt: layered(L('hit.metal.1', 0.7), L('steam', 0.7, 0.06)),
  eat: cue('crunch'),
  cast: layered(L('air.slice.1', 0.6), L('cast', 0.8, 0.04)),
  plop: cue('drop'),
  bite: cue('mud', 0.8, 1.4),
  catch: layered(L('water', 0.8), L('cork', 0.9, 0.22)),
  splash: cue('water'),
  lullaby: cue('star', 0.58, 0.58),
  morning: cue('bird'),
  dusk: cue('glint', 0.8, 0.66),
  night: cue('star', 0.65, 0.75),
  dawn: layered(L('bird'), L('glint', 0.6, 0.3)),
  go: cue('brass', 1, 1.15),
  boing: cue('bounce'),
  giggle: cue('chuckle'),
  gate: layered(L('metal.latch'), L('creak.1', 1, 0.08, 0.8)),
  claw: cue('air.slice.2', 1, 0.85),
  splat: cue('mud'),
  cluck: cue('hen'),
  oink: cue('pig'),
  moo: cue('cow'),
  baa: cue('lamb'),
  squeak: cue('mouse', 0.7, 0.78),
  quack: cue('duck'),
  woof: cue('puppy'),
  meow: cue('cat'),
  hum: cue('bee', 0.75),
  toot: cue('whistle'),
  sting: layered(L('air.slice.1'), L('tap', 1, 0.07)),
  fusetick: cue('metal.click', 0.55),
  ringroll: cue('roll'),
  dizzy: cue('bounce', 0.8, 0.71),
  windup: cue('air.draw.2', 0.93, 0.59),
  bow: layered(L('belt.handle', 0.7), L('air.slice.1', 0.8, 0.11)),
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

  // Work: tools and gathering.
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
      [L('soil')],
      [L('step.gravel.1', 0.9, 0, 0.8), L('hit.soft.1', 0.6)],
      [L('step.mud.1', 1, 0, 0.9), L('hit.soft.2', 0.5)],
      [L('step.gravel.3', 0.9, 0, 0.95), L('cloth.3', 0.3, 0.05)],
    ],
    dist: true,
  },
  plant: {
    takes: [
      [L('soil', 0.75), L('pour', 0.4, 0.07)],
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
    takes: [[L('cloth.1')], [L('cloth.2', 1.1)], [L('cloth.3', 1.1), L('belt.handle', 0.3, 0.05)]],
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
      [L('air.draw.1', 1.4), L('metal.click', 0.55, 0.15)],
      [L('air.draw.2', 1.4), L('hit.metal.2', 0.4, 0.17)],
    ],
  },
  thunk: {
    takes: [[L('hit.wood.l2', 1, 0, 0.82)], [L('hit.wood.l1', 1, 0, 0.78)]],
    dist: true,
  },
  bonk: {
    takes: [[L('hit.wood.1', 1, 0, 0.8)], [L('hit.wood.2', 1, 0, 0.85)]],
    dist: true,
    weight: 0.08,
    hold: 0.2,
  },
  thump: { takes: [[L('hit.plank.1', 1, 0, 0.8), L('hit.soft.1', 0.7, 0, 0.6)]], weight: 0.12, hold: 0.3 },
  stomp: {
    takes: [[L('hit.plank.2', 1, 0, 0.62), L('hit.soft.2', 0.8, 0, 0.5)]],
    weight: 0.28,
    hold: 0.5,
    room: 1.3,
  },
  boom: { takes: [[L('hit.plank.1', 0.8, 0, 0.45)]], weight: 0.3, hold: 0.7, room: 1.4 },
  clang: {
    takes: [[L('hit.metal.1', 1.1)], [L('hit.metal.2', 1.2, 0, 0.9)]],
    dist: true,
  },
  shield: { takes: [[L('hit.metal.2', 0.9, 0, 1.3)]], dist: true },
  arrow: { takes: [[L('air.slice.2', 0.9, 0, 1.5)]], dist: true, jitter: 0.08 },
  throw: {
    takes: [[L('air.slice.1', 1, 0, 1.15)], [L('air.draw.1', 1.2, 0, 1.3)]],
    dist: true,
  },
  whoosh: { takes: [[L('air.slice.2', 1.1, 0, 0.72)]], dist: true },
  hop: { takes: [[L('cloth.3', 0.6)]], dist: true },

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
      [L('creak.1', 0.9), L('metal.latch', 0.7, 0.3), L('hit.wood.1', 0.6, 0.34)],
      [L('creak.2', 0.9), L('metal.latch', 0.7, 0.4), L('hit.wood.2', 0.6, 0.44)],
    ],
    weight: 0.18,
    hold: 0.8,
    room: 1.1,
  },
  open: {
    takes: [
      [L('book.open'), L('book.flip.3', 0.5, 0.07)],
      [L('book.open', 1, 0, 0.95), L('book.flip.2', 0.4, 0.08)],
    ],
    room: 0.7,
  },
  close: {
    takes: [[L('book.close')], [L('book.close', 1, 0, 1.06)]],
    room: 0.7,
  },
  flip: { takes: [[L('book.flip.1')], [L('book.flip.2')], [L('book.flip.3')]], room: 0.6 },
  sticker: {
    takes: [[L('book.flip.3', 0.9)], [L('book.flip.2', 0.8)]],
  },
  give: {
    takes: [
      [L('cloth.2', 0.8), L('coin.1', 0.6, 0.05)],
      [L('cloth.3', 0.8), L('belt.handle', 0.35, 0.03), L('coin.1', 0.5, 0.07, 0.94)],
    ],
  },
  grab: {
    takes: [[L('cloth.3', 0.9), L('belt.handle', 0.3, 0.02)], [L('cloth.2', 0.9)]],
    dist: true,
  },
  lean: { takes: [[L('cloth.2', 0.6)]], dist: true },
  equip: {
    takes: [
      [L('belt.handle'), L('metal.click', 0.6, 0.12)],
      [L('belt.handle', 1, 0, 0.94), L('metal.latch', 0.4, 0.14)],
    ],
  },
  upgrade: {
    takes: [[L('hit.metal.1', 0.9, 0, 0.75), L('metal.latch', 0.5, 0.1), L('glint', 0.8, 0.18)]],
    weight: 0.15,
    hold: 0.6,
    room: 1.1,
  },
  coin: {
    takes: [[L('coin.1')], [L('coin.1', 0.9, 0, 1.08)], [L('coin.1', 1, 0, 0.93)]],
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
