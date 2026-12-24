// The two-legged rig: assembly of merged joint meshes, and the pose engine that drives every biped (Ellie, friends,
// villagers, undead, golems...). Conventions (feet at y=0, facing +Z, character's right is -X):
//   shoulder / hip "forward" angles are written as rotation.x = -angle; elbow / knee flex as -elbow, +knee.
//   spine and head lean forward with +rotation.x.  A tool held in the hand points at pitch phi = mount - (shoulder + elbow)
//   (+lean), measured from straight up toward +Z.
import * as THREE from 'three';
import { BowPose } from './archer.ts';
import type { Gesture } from '../playground.ts';
import type { Clip } from '../../../core/types.ts';
import { Blender, blinkAt, clamp, joint, mkMesh, pulse, sat, smooth, TAU, type Mats } from './kit.ts';
import { MOUNT, type ToolGeo, type ToolKind, type ToolSpec, parseTool, toolGeo } from './tools.ts';

export interface Part {
  matte?: THREE.BufferGeometry | null;
  metal?: THREE.BufferGeometry | null;
  glow?: THREE.BufferGeometry | null;
  glass?: THREE.BufferGeometry;
}
export interface Dims {
  /** height of the hip joint above the floor */
  hipY: number;
  L1: number;
  L2: number;
  /** half distance between hips / shoulders */
  legX: number;
  shX: number;
  /** waist above hips, shoulders above waist, neck above waist */
  waistY: number;
  shY: number;
  neckY: number;
  arm1: number;
  arm2: number;
  /** eye line above the neck pivot, and eye half spacing, mouth line */
  eyeY: number;
  mouthY: number;
  /** face surface z at the eye line */
  faceZ: number;
  /** height of the top of the head above the neck pivot, for dizzy stars */
  topY: number;
  /** how long the whole thing is, feet to crown (reporting) */
  height: number;
  /** foot sole to ankle */
  ankle: number;
}
export interface ChainSeg {
  part: Part;
  len: number;
}
export interface ChainDef {
  name: string;
  parent: 'head' | 'spine' | 'hips';
  at: [number, number, number];
  segs: ChainSeg[];
  /** rest pitch / roll of the first segment and the lag added to every later one */
  base: [number, number];
  /** movement streaming (backwards), idle sway amplitude, wind response, frequency, phase */
  stream: number;
  sway: number;
  wind: number;
  freq: number;
  phase: number;
  /** x or z biased sway: 0 = pitch (fore-aft), 1 = roll (sideways), 2 = both */
  axis: 0 | 1 | 2;
  /** the side (+1 = +X, -1 = -X) this swings out to in wind and when turning */
  side: number;
}
export interface BipedParts {
  dims: Dims;
  hips: Part;
  torso: Part;
  head: Part;
  eyes: Part | null;
  lids: Part | null;
  mouth: Part | null;
  /** Speech follows the slope of the chin. Each part is centred on the lip line. */
  speech?: { tilt: number; rest: number; open: number; stretch: number };
  /** Separate inside of a closed mouth, revealed as the jaw moves. */
  voice?: Part;
  /** Furniture stays on the floor when the person nods or breathes. */
  station?: Part;
  /** Shoulder flexion, yaw and elbow flexion, with optional spread for bulky luggage. */
  holdL?: readonly [number, number, number, number?];
  holdR?: readonly [number, number, number, number?];
  /** Short, thick stave for the block archers. Keep draw depth unchanged. */
  shortBow?: boolean;
  brows: Part | null;
  uArmL: Part;
  fArmL: Part;
  uArmR: Part;
  fArmR: Part;
  thighL: Part;
  shinL: Part;
  footL: Part | null;
  thighR: Part;
  shinR: Part;
  footR: Part | null;
  chains: ChainDef[];
  /** eye/mouth/brow rest heights relative to the neck pivot */
  eyeAt: readonly [number, number, number];
  mouthAt: readonly [number, number, number];
  browAt: readonly [number, number, number];
  /** gait speed: cycles per second, stride and bounce scale */
  gait: number;
  stride: number;
  /** personal bounce / energy */
  energy: number;
  /** head scale about the neck pivot (big expressive heads) */
  headScale: number;
  /** Keep greetings in front of broad ears and hair. */
  wideWave?: boolean;
  /** Capsule figures turn and nod from the waist. */
  singleBody?: boolean;
  /** Slight turn used by three-quarter resting portraits. */
  headYaw?: number;
  /** arms held forward (zombie-like) and a forward hunch of the spine */
  armFwd: number;
  hunch: number;
  /** blink seed */
  seed: number;
  /** is the character able to talk with a mouth (faceless ones keep still) */
  hq: boolean;
  /** resting arm out angle, elbow bend, a hunch */
  armOut: number;
  /** whole-body "build" offsets used to keep tools out of the body */
  tools: boolean;
}

// channel indices
const HIPY = 0;
const HRX = 1;
const HRY = 2;
const HRZ = 3;
const HPZ = 4;
const SPX = 5;
const SPY = 6;
const SPZ = 7;
const HDX = 8;
const HDY = 9;
const HDZ = 10;
const LAX = 11;
const LAY = 12;
const LAZ = 13;
const LEL = 14;
const RAX = 15;
const RAY = 16;
const RAZ = 17;
const REL = 18;
const LHX = 19;
const LHZ = 20;
const LKN = 21;
const LFT = 22;
const RHX = 23;
const RHZ = 24;
const RKN = 25;
const RFT = 26;
const BLINK = 27;
const MOUTH = 28;
const SMILE = 29;
const BROW = 30;
const MV = 31;
const LIE = 33;
const JUMP = 34;
const DIZ = 35;
const TOOLPHI = 36; // tool tilt tweak (radians) used by fishing twitch
const WAVE = 37;
const NCH = 38;

interface Chain {
  def: ChainDef;
  gs: THREE.Group[];
}

export interface ActorImpl {
  root: THREE.Group;
  pose(
    clip: Clip,
    time: number,
    phase: number,
    tool: string | null,
    reduced: boolean,
    gesture?: Gesture,
    beat?: number,
    viewYaw?: number,
  ): void;
  dispose(): void;
  tris: number;
  draws: number;
}
export interface BipedActor extends ActorImpl {
  /** test hook: world-space direction of the held tool (written into out) */
  toolDir(out: THREE.Vector3): THREE.Vector3 | null;
}

const WIND_X = 1;

export function assembleBiped(parts: BipedParts, mats: Mats, ownGeos: THREE.BufferGeometry[]): BipedActor {
  const D = parts.dims;
  const root = new THREE.Group();
  root.name = 'actor';
  let tris = 0;
  const seen = new Set<THREE.BufferGeometry>();
  const addPart = (p: Part | null, parent: THREE.Object3D, name: string): THREE.Mesh[] => {
    const out: THREE.Mesh[] = [];
    if (!p) return out;
    const list: [THREE.BufferGeometry | null | undefined, THREE.Material][] = [
      [p.matte, mats.matte],
      [p.metal, mats.metal],
      [p.glow, mats.glow],
      [p.glass, mats.glass],
    ];
    for (const [g, m] of list) {
      if (!g) continue;
      out.push(mkMesh(g, m, name, parent));
      if (!seen.has(g)) {
        seen.add(g);
        ownGeos.push(g);
        tris += (g.getIndex()?.count ?? 0) / 3;
      }
    }
    return out;
  };

  const hips = joint(root, 'hips', 0, D.hipY, 0);
  if (parts.station) addPart(parts.station, root, 'station');
  addPart(parts.hips, hips, 'hips');
  const spine = joint(hips, 'spine', 0, D.waistY, 0);
  addPart(parts.torso, spine, 'torso');
  const neck = joint(spine, 'neck', 0, D.neckY, 0);
  const head = joint(neck, 'head', 0, 0, 0);
  head.scale.setScalar(parts.headScale);
  addPart(parts.head, head, 'head');
  let eyes: THREE.Mesh[] = [];
  let lids: THREE.Mesh[] = [];
  const eg = joint(head, 'eyes', parts.eyeAt[0], parts.eyeAt[1], parts.eyeAt[2]);
  const lg = joint(head, 'lids', parts.eyeAt[0], parts.eyeAt[1], parts.eyeAt[2]);
  const mg = joint(head, 'mouth', parts.mouthAt[0], parts.mouthAt[1], parts.mouthAt[2]);
  const speech = parts.speech;
  if (speech) mg.rotation.x = speech.tilt;
  const bg = joint(head, 'brows', parts.browAt[0], parts.browAt[1], parts.browAt[2]);
  eyes = addPart(parts.eyes, eg, 'eyes');
  lids = addPart(parts.lids, lg, 'lids');
  addPart(parts.mouth, mg, 'mouth');
  const voice = parts.voice ? joint(mg, 'speech', 0, 0, 0) : null;
  if (voice && parts.voice) addPart(parts.voice, voice, 'speech');
  addPart(parts.brows, bg, 'brows');
  for (const l of lids) l.visible = false;

  // arms
  const shL = joint(spine, 'shoulderL', D.shX, D.shY, 0);
  const shR = joint(spine, 'shoulderR', -D.shX, D.shY, 0);
  addPart(parts.uArmL, shL, 'uArmL');
  addPart(parts.uArmR, shR, 'uArmR');
  const elL = joint(shL, 'elbowL', 0, -D.arm1, 0);
  const elR = joint(shR, 'elbowR', 0, -D.arm1, 0);
  addPart(parts.fArmL, elL, 'fArmL');
  addPart(parts.fArmR, elR, 'fArmR');
  const handL = joint(elL, 'handL', 0, -D.arm2, 0);
  const handR = joint(elR, 'handR', 0, -D.arm2, 0);

  // legs
  const hpL = joint(hips, 'hipL', D.legX, 0, 0);
  const hpR = joint(hips, 'hipR', -D.legX, 0, 0);
  addPart(parts.thighL, hpL, 'thighL');
  addPart(parts.thighR, hpR, 'thighR');
  const knL = joint(hpL, 'kneeL', 0, -D.L1, 0);
  const knR = joint(hpR, 'kneeR', 0, -D.L1, 0);
  addPart(parts.shinL, knL, 'shinL');
  addPart(parts.shinR, knR, 'shinR');
  const ftL = joint(knL, 'ankleL', 0, -D.L2, 0);
  const ftR = joint(knR, 'ankleR', 0, -D.L2, 0);
  addPart(parts.footL, ftL, 'footL');
  addPart(parts.footR, ftR, 'footR');

  // secondary chains (hair, cape, satchel, tails, ears)
  const chains: Chain[] = [];
  for (const def of parts.chains) {
    const par = def.parent === 'head' ? head : def.parent === 'spine' ? spine : hips;
    let p: THREE.Object3D = par;
    const gs: THREE.Group[] = [];
    let at: [number, number, number] = def.at;
    def.segs.forEach((sg, i) => {
      const g = joint(p, `${def.name}${i}`, at[0], at[1], at[2]);
      addPart(sg.part, g, `${def.name}${i}`);
      gs.push(g);
      p = g;
      at = [0, -sg.len, 0];
    });
    chains.push({ def, gs });
  }

  // tool mounts: one tiny pair of meshes per actor, geometry swapped by kind (shared, cached)
  const toolHolder = new THREE.Group();
  toolHolder.name = 'tool';
  toolHolder.visible = false;
  const phMatte = new THREE.BufferGeometry();
  const phMetal = new THREE.BufferGeometry();
  const phGlow = new THREE.BufferGeometry();
  const toolMatte = mkMesh(phMatte, mats.matte, 'toolMatte', toolHolder);
  const toolMetal = mkMesh(phMetal, mats.metal, 'toolMetal', toolHolder);
  const toolGlow = mkMesh(phGlow, mats.glow, 'toolGlow', toolHolder);
  toolMatte.frustumCulled = false;
  toolMetal.frustumCulled = false;
  toolGlow.frustumCulled = false;
  handR.add(toolHolder);
  let bowPose: BowPose | undefined;
  let curTool: ToolSpec | null = null;
  let curGeo: ToolGeo | null = null;
  const toolOn = (spec: ToolSpec | null): void => {
    if (spec === curTool && (spec === null || curGeo)) return;
    curTool = spec;
    if (!spec) {
      toolHolder.visible = false;
      curGeo = null;
      return;
    }
    const tg = toolGeo(spec);
    curGeo = tg;
    toolMatte.geometry = tg.matte;
    toolMetal.geometry = tg.metal;
    if (tg.glow) {
      toolGlow.geometry = tg.glow;
      toolGlow.visible = true;
    } else toolGlow.visible = false;
    if (spec.kind === 'bow' && parts.shortBow) toolHolder.scale.set(1.85, D.height * 0.345, 1);
    else toolHolder.scale.setScalar(1);
    const m = MOUNT[spec.kind];
    toolHolder.rotation.set(m[0], m[1], m[2]);
    toolHolder.position.set(0, -0.015, 0.0);
    (spec.kind === 'bow' ? handL : handR).add(toolHolder);
    toolHolder.visible = true;
  };

  // dizzy stars (shared tiny geometry, only drawn while dizzy)
  const diz = new THREE.Group();
  diz.name = 'dizzy';
  diz.visible = false;
  diz.position.set(0, D.topY + 0.05, 0);
  head.add(diz);
  const dizGeo = dizzyGeo();
  const dizMesh = mkMesh(dizGeo, mats.glow, 'dizzyStars', diz);
  dizMesh.frustumCulled = false;

  const bl = new Blender(NCH);
  const c = bl.cur;
  const t = bl.tgt;
  const hq = parts.hq;
  const gait = parts.gait;
  const stride = parts.stride;
  const energy = parts.energy;
  const seed = parts.seed;
  const L1 = D.L1;
  const L2 = D.L2;
  const restOut = parts.armOut;
  const drawCount = countDraws(root);
  const _q = new THREE.Quaternion();
  const _v = new THREE.Vector3();

  function setTool(kind: ToolKind | null, ph: number): void {
    // right-hand pitch: arm sets (RAX,REL) so the tool tilts to phi (bow: left hand)
    if (kind === null) return;
    const m = MOUNT[kind];
    const need = m[0] - ph;
    if (kind === 'bow') {
      if (parts.shortBow) {
        // At rest the archer carries its bow beside its ribs, below eye level.
        t[LAX] = need * 0.21;
        t[LEL] = need * 0.79;
        t[LAY] = 0.32;
        t[LAZ] = 0.11;
      } else {
        t[LAX] = need * 0.72;
        t[LEL] = need * 0.28;
      }
    } else {
      t[RAX] = need * 0.45;
      t[REL] = need * 0.55;
    }
  }

  function walkCycle(time: number, amp: number, ra: number): void {
    const ph = time * gait * TAU;
    const sL = Math.sin(ph);
    const sR = -sL;
    const A = 0.62 * stride * amp;
    const K = 1.05 * amp;
    t[LHX] += A * sL;
    t[RHX] += A * sR;
    t[LKN] += 0.1 + K * Math.max(0, Math.cos(ph));
    t[RKN] += 0.1 + K * Math.max(0, -Math.cos(ph));
    // toe push-off: ankle extends as the leg trails
    t[LFT] += -0.28 * Math.max(0, -sL) * amp;
    t[RFT] += -0.28 * Math.max(0, -sR) * amp;
    const B = 0.55 * stride * amp;
    t[LAX] += -B * sL;
    t[RAX] += -B * sR;
    t[LEL] += 0.22 + 0.45 * amp * Math.max(0, sR) * 0.9;
    t[REL] += 0.22 + 0.45 * amp * Math.max(0, sL) * 0.9;
    t[HRY] += 0.12 * amp * sL;
    t[SPY] += -0.16 * amp * sL;
    t[HDY] += 0.05 * amp * sL;
    t[HRZ] += 0.035 * amp * Math.cos(ph);
    t[SPZ] += -0.03 * amp * Math.cos(ph);
    t[HRX] += 0.05 * amp * (1 + 0.0 * ra);
    t[HDX] += -0.02 * amp + 0.012 * amp * Math.cos(ph * 2);
    t[SPX] += 0.01 * amp * Math.sin(ph * 2);
  }

  function idleCycle(time: number, e: number): void {
    const br = Math.sin(time * 1.9 + seed * 6) * 0.5 + 0.5;
    t[SPX] += 0.012 + 0.014 * br * e;
    t[HDX] += -0.012 * br * e;
    t[LAX] += 0.03 * Math.sin(time * 1.1 + 1) * e;
    t[RAX] += 0.03 * Math.sin(time * 1.1 + 2) * e;
    t[LAZ] += 0.015 * br * e;
    t[RAZ] += -0.015 * br * e;
    t[LEL] += 0.14;
    t[REL] += 0.14;
    // weight shift: slow roll that moves the weight over one leg, and a soft bend in the other knee
    const w = Math.sin(time * 0.42 + seed * 9);
    t[HRZ] += 0.026 * w * e;
    t[SPZ] += -0.02 * w * e;
    t[LKN] += 0.06 + 0.1 * Math.max(0, w) * e;
    t[RKN] += 0.06 + 0.1 * Math.max(0, -w) * e;
    t[LHX] += 0.03 + 0.07 * Math.max(0, w) * e;
    t[RHX] += 0.03 + 0.07 * Math.max(0, -w) * e;
    t[LHZ] += 0.02;
    t[RHZ] += -0.02;
    // looking about
    t[HDY] += (0.32 * Math.sin(time * 0.37 + seed * 5) + 0.12 * Math.sin(time * 0.91)) * e;
    t[HDX] += 0.05 * Math.sin(time * 0.53 + 1) * e;
    t[HDZ] += 0.04 * Math.sin(time * 0.29 + seed) * e;
    t[SMILE] += 0.45;
  }

  function pose(
    clip: Clip,
    time: number,
    phase: number,
    tool: string | null,
    reduced: boolean,
    gesture?: Gesture,
    beat = 0,
    viewYaw = 0,
  ): void {
    if (!Number.isFinite(time)) time = 0;
    if (!Number.isFinite(phase)) phase = 0;
    const ph = Math.min(1, Math.max(0, phase));
    const ra = reduced ? 0.35 : 1;
    const spec = parts.tools ? parseTool(tool) : null;
    toolOn(spec);
    const kind = spec ? spec.kind : null;
    bl.begin(gesture ?? clip, time, reduced);
    const e = energy * ra;

    switch (clip) {
      case 'idle':
        idleCycle(time, e);
        if (kind)
          setTool(
            kind,
            kind === 'sword' ? -0.12 : kind === 'rod' ? 0.55 : kind === 'bow' ? 0.0 : kind === 'spade' ? 0.05 : 0.95,
          );
        if (kind === 'bow') {
          t[RAX] = 0.1;
          t[REL] = 0.3;
        }
        break;
      case 'walk': {
        t[MV] = 1;
        walkCycle(time, ra < 1 ? 0.85 : 1, ra);
        if (kind) {
          // carried tools: arm holds still, the gait only bobs it
          const bob = Math.sin(time * gait * TAU * 2) * 0.03 * ra;
          setTool(
            kind,
            kind === 'sword' ? 0.1 : kind === 'rod' ? 0.8 : kind === 'bow' ? 0.0 : kind === 'spade' ? -0.2 : 1.1,
          );
          if (kind === 'bow') {
            t[LAX] += bob;
          } else {
            t[RAX] += bob;
          }
          t[RAX] = kind === 'bow' ? t[RAX]! + 0.14 * Math.sin(time * gait * TAU) : t[RAX]!;
        }
        t[SMILE] += 0.25;
        break;
      }
      case 'talk': {
        idleCycle(time, e * 0.7);
        const syl =
          Math.abs(Math.sin(time * 9.3)) * Math.abs(Math.sin(time * 5.1 + 1)) * (0.55 + 0.45 * Math.sin(time * 1.7));
        t[MOUTH] += syl;
        t[HDX] += 0.05 * Math.sin(time * 4.6) * ra + 0.03;
        t[HDY] *= 0.35;
        t[BROW] += 0.35 * Math.max(0, Math.sin(time * 2.3 + 1));
        const g1 = Math.max(0, Math.sin(time * 2.1));
        const g2 = Math.max(0, Math.sin(time * 1.7 + 2));
        if (kind) {
          setTool(kind, kind === 'sword' ? -0.12 : 0.9);
        } else {
          t[RAX] += (0.75 * g1 + 0.1) * ra;
          t[REL] += 0.55 * g1 * ra;
          t[RAZ] += -0.18 * g1 * ra;
        }
        t[LAX] += 0.55 * g2 * ra;
        t[LEL] += 0.7 * g2 * ra;
        t[LAZ] += 0.2 * g2 * ra;
        t[SPX] += 0.03 * g1;
        break;
      }
      case 'wave': {
        idleCycle(time, e * 0.5);
        const wv = Math.sin(time * 9.5);
        if (!kind && parts.holdL && parts.holdR) {
          // A friendly nod when both hands are full.
          t[HDX] += 0.25 * Math.sin(time * 5.2);
          t[SMILE] += 0.71;
          t[BROW] += 0.44;
          break;
        }
        // The bow is on the left hand. Other equipped tools are on the right.
        const left = kind ? kind !== 'bow' : !!parts.holdR;
        const A = left ? LAZ : RAZ;
        const sg = left ? 1 : -1;
        // Treat this as an absolute angle. Wide resting stances would
        // otherwise curl a waving branch right through the head.
        const wide = parts.wideWave;
        t[A] = sg * ((wide ? 1.92 : 2.054) - restOut + 0.103 * wv * ra);
        t[WAVE] = sg * ((wide ? 0.56 : 0.746) + (wide ? 0.29 : 0.453) * wv * ra);
        if (wide) t[left ? LAY : RAY] = -sg * 0.56;
        t[left ? LEL : REL] = 0.405 + 0.146 * wv * ra;
        t[left ? LAX : RAX] = 0.1;
        t[SMILE] += 0.6;
        t[MOUTH] += 0.25 * (0.5 + 0.5 * Math.sin(time * 4));
        t[HDZ] += (left ? -1 : 1) * (wide ? 0.046 : 0.14);
        t[SPZ] += (left ? -1 : 1) * 0.04;
        t[BROW] += 0.5;
        if (kind) setTool(kind, kind === 'sword' ? -0.1 : 0.9);
        break;
      }
      case 'swing': {
        swing(kind, ph, ra);
        break;
      }
      case 'attack': {
        if (kind) swing(kind, ph, ra);
        else lunge(ph, ra);
        t[MOUTH] += 0.5 * pulse(ph, 0.2, 0.7);
        t[BROW] += -0.7;
        break;
      }
      case 'fish': {
        idleCycle(time, e * 0.35);
        t[HDX] += 0.12;
        const bite = Math.max(0, Math.sin(time * 0.9 + 0.7)) ** 6;
        const tw = (0.06 * Math.sin(time * 1.3) + 0.18 * bite * Math.sin(time * 22)) * ra;
        t[TOOLPHI] = tw;
        // rod forward, both hands on it
        // The first half of the phase is the cast. Hold halfway until
        // something bites, then lift the tip to take up the line.
        const flick = ph < 0.5 ? Math.sin(ph * 2 * Math.PI) * 0.52 : Math.min(1, (ph - 0.5) * 6) * 0.42;
        const phi = kind === 'rod' ? 0.55 + tw - flick * ra : 0.55;
        t[RAX] = (MOUNT.rod[0] - phi) * 0.5;
        t[REL] = (MOUNT.rod[0] - phi) * 0.5;
        t[LAX] = 0.55;
        t[LEL] = 1.15;
        t[LAZ] = -0.3;
        t[SPX] += 0.06;
        t[BROW] += -0.1 + 0.4 * bite;
        t[SMILE] -= 0.2;
        t[HDY] *= 0.3;
        break;
      }
      case 'cheer': {
        idleCycle(time, e * 0.3);
        const f = time * 5.2;
        const up = Math.abs(Math.sin(f));
        t[JUMP] = 0.2 * up * ra;
        t[LKN] += 0.5 * (1 - up) * ra + 0.1;
        t[RKN] += 0.5 * (1 - up) * ra + 0.1;
        t[LHX] += 0.25 * (1 - up) * ra;
        t[RHX] += 0.25 * (1 - up) * ra;
        t[LAX] = 2.7 + 0.25 * Math.sin(f * 2);
        t[RAX] = 2.7 + 0.25 * Math.sin(f * 2 + 1.3);
        t[LAZ] = 0.28;
        t[RAZ] = -0.28;
        t[LEL] = 0.25;
        t[REL] = 0.25;
        t[MOUTH] += 0.75;
        t[SMILE] += 0.7;
        t[BROW] += 0.7;
        t[HDX] += -0.18;
        t[SPX] += -0.08;
        t[SPZ] += 0.06 * Math.sin(f);
        if (kind) setTool(kind, kind === 'sword' ? 0.4 : 1.2);
        if (kind) {
          t[RAX] = 2.4;
          t[REL] = 0.4;
        }
        break;
      }
      case 'hurt': {
        const env = ph < 0.14 ? ph / 0.14 : 1 - smooth((ph - 0.14) / 0.86);
        idleCycle(time, 0);
        t[SPX] += -0.3 * env;
        t[HDX] += -0.28 * env;
        t[HRX] += -0.12 * env;
        t[HPZ] += -0.09 * env * ra;
        t[LAX] += -0.4 * env;
        t[RAX] += -0.4 * env;
        t[LAZ] += 0.7 * env;
        t[RAZ] += -0.7 * env;
        t[LEL] += 0.5 * env;
        t[REL] += 0.5 * env;
        t[LKN] += 0.35 * env;
        t[RKN] += 0.35 * env;
        t[LHX] += 0.2 * env;
        t[RHX] += -0.12 * env;
        t[BLINK] += 0.95 * env;
        t[MOUTH] += 0.8 * env;
        t[BROW] += 0.9 * env;
        t[SMILE] -= 1.2 * env;
        t[HRZ] += 0.1 * Math.sin(ph * 25) * (1 - ph) * ra;
        if (kind) setTool(kind, 0.5);
        break;
      }
      case 'sleep': {
        t[LIE] = 1;
        const br = Math.sin(time * 1.3);
        t[SPX] += 0.012 * br;
        t[LAX] = 0.02;
        t[RAX] = 0.02;
        t[LAZ] = 0.18;
        t[RAZ] = -0.12;
        t[LEL] = 0.15;
        t[REL] = 0.55;
        t[HDX] += 0.05 * br;
        t[HDZ] += 0.08;
        t[BLINK] = 1;
        t[SMILE] += 0.35;
        t[MOUTH] += 0.05 * (0.5 + 0.5 * br);
        t[BROW] += -0.15;
        break;
      }
      case 'hop': {
        const f = time * 7;
        const s = Math.sin(f);
        const up = Math.max(0, s);
        t[JUMP] = 0.3 * up * ra * (0.6 + 0.4 * energy);
        const sq = 1 - up;
        t[LKN] += 0.2 + 0.7 * sq * ra;
        t[RKN] += 0.2 + 0.7 * sq * ra;
        t[LHX] += 0.1 + 0.3 * sq * ra;
        t[RHX] += 0.1 + 0.3 * sq * ra;
        t[LFT] += -0.4 * up;
        t[RFT] += -0.4 * up;
        t[LAX] = 0.5 + 1.0 * up * ra;
        t[RAX] = 0.5 + 1.0 * up * ra;
        t[LAZ] = 0.3 + 0.3 * up;
        t[RAZ] = -0.3 - 0.3 * up;
        t[LEL] = 0.5;
        t[REL] = 0.5;
        t[SPX] += 0.1 * sq * ra;
        t[MOUTH] += 0.35 * up;
        t[SMILE] += 0.8;
        t[BROW] += 0.4 * up;
        t[MV] = 0.4;
        if (kind) setTool(kind, kind === 'sword' ? 0.1 : 1.1);
        break;
      }
      case 'dizzy': {
        const f = time * 2.6;
        t[DIZ] = 1;
        idleCycle(time, 0);
        t[SPX] += 0.1 + 0.12 * Math.sin(f) * ra;
        t[SPZ] += 0.16 * Math.cos(f) * ra;
        t[HDX] += 0.12 * Math.sin(f + 1.2) * ra;
        t[HDZ] += 0.28 * Math.cos(f + 0.5) * ra;
        t[HDY] = 0.3 * Math.sin(f * 0.5) * ra;
        t[HRZ] += 0.08 * Math.sin(f * 0.9) * ra;
        t[HRY] += 0.15 * Math.sin(f * 0.7) * ra;
        t[LKN] += 0.15 + 0.1 * Math.max(0, Math.sin(f));
        t[RKN] += 0.15 + 0.1 * Math.max(0, -Math.sin(f));
        t[LAX] += 0.2 * Math.sin(f + 1);
        t[RAX] += 0.2 * Math.sin(f + 2.5);
        t[LAZ] += 0.55;
        t[RAZ] += -0.55;
        t[MOUTH] += 0.35 + 0.25 * Math.sin(f * 2);
        t[BLINK] += 0.45 + 0.4 * Math.sin(f * 3.3);
        t[SMILE] -= 0.5;
        t[BROW] += -0.2;
        if (kind) setTool(kind, 0.7);
        break;
      }
      case 'calm': {
        idleCycle(time * 0.55, e * 0.6);
        t[SMILE] += 0.45;
        t[BLINK] += 0.38;
        t[BROW] += 0.1;
        t[HDX] += 0.04;
        t[HDZ] += 0.05;
        t[LAX] += 0.22;
        t[RAX] += 0.22;
        t[LEL] += 0.25;
        t[REL] += 0.25;
        t[SPX] += -0.02;
        if (kind) setTool(kind, kind === 'sword' ? -0.2 : 0.9);
        break;
      }
      default: {
        // 'look': head up, a hand shading the eyes
        idleCycle(time, e * 0.5);
        t[HDX] += -0.4 - 0.05 * Math.sin(time * 1.1);
        t[HDY] *= 0.3;
        t[SPX] += -0.05;
        t[BROW] += 0.5;
        t[MOUTH] += 0.15;
        if (kind) {
          setTool(kind, 0.8);
          t[LAX] = 1.75;
          t[LEL] = 1.8;
          t[LAZ] = -0.1;
        } else {
          t[RAX] = 1.8;
          t[REL] = 1.9;
          t[RAZ] = -0.1;
        }
        break;
      }
    }
    if (gesture) {
      t[JUMP] = 0;
      t[WAVE] = 0;
      t[MV] = 0;
      if (gesture === 'stretch' || gesture === 'tend' || gesture === 'chat') {
        // Ambient idle moments layered on the idle pose; feet never leave the ground.
        const b = clamp(beat, 0, 1);
        const free = !kind;
        if (gesture === 'stretch') {
          // rise slowly, hold, then let go with a small settle
          const up = smooth(clamp(b / 0.4, 0, 1)) * (1 - smooth(clamp((b - 0.66) / 0.34, 0, 1))) * ra;
          const yawn = Math.sin(Math.PI * clamp((b - 0.2) / 0.5, 0, 1)) * ra;
          if (free) {
            t[LAX] += (2.6 - t[LAX]!) * up;
            t[RAX] += (2.6 - t[RAX]!) * up;
            t[LAZ] += -0.18 * up;
            t[RAZ] += 0.18 * up;
            t[LEL] += -t[LEL]! * 0.8 * up;
            t[REL] += -t[REL]! * 0.8 * up;
          }
          t[SPX] += -0.16 * up;
          t[HDX] += -0.3 * up;
          t[LFT] += -0.22 * up;
          t[RFT] += -0.22 * up;
          t[MOUTH] += 0.5 * yawn;
          t[BLINK] += 0.8 * yawn;
        } else if (gesture === 'tend') {
          // bend from the knees and spine to look at a plant, a little sniff, then rise
          const dip = smooth(clamp(b / 0.3, 0, 1)) * (1 - smooth(clamp((b - 0.74) / 0.26, 0, 1))) * ra;
          const sniff = Math.max(0, Math.sin(b * TAU * 2.5)) * clamp((b - 0.3) / 0.1, 0, 1) * dip;
          t[SPX] += 0.5 * dip;
          t[HDX] += 0.22 * dip + 0.07 * sniff;
          t[LHX] += 0.4 * dip;
          t[RHX] += 0.4 * dip;
          t[LKN] += 0.7 * dip;
          t[RKN] += 0.7 * dip;
          t[HDY] *= 1 - 0.6 * dip;
          if (free) {
            t[RAX] += (0.35 - t[RAX]!) * dip;
            t[REL] += (0.5 - t[REL]!) * dip;
            t[LAX] += (0.1 - t[LAX]!) * dip;
          }
          t[SMILE] += 0.3 * dip;
        } else {
          // listening and talking with the hands, nodding on the beat
          const env = smooth(clamp(b / 0.15, 0, 1)) * (1 - smooth(clamp((b - 0.85) / 0.15, 0, 1))) * ra;
          const nod = Math.sin(b * TAU * 3);
          const g1 = Math.max(0, Math.sin(b * TAU * 2 + 0.4));
          const g2 = Math.max(0, Math.sin(b * TAU * 1.5 + 2.2));
          t[HDX] += 0.08 * nod * env + 0.04 * env;
          t[HDY] *= 1 - 0.65 * env;
          t[HDY] += 0.1 * Math.sin(b * TAU) * env;
          t[MOUTH] += 0.4 * g1 * env;
          t[BROW] += 0.3 * g2 * env;
          t[SMILE] += 0.3 * env;
          t[SPX] += 0.03 * g1 * env;
          if (free) {
            t[RAX] += (0.9 * g1 + 0.1) * env;
            t[REL] += 0.6 * g1 * env;
            t[RAZ] += -0.15 * g1 * env;
            t[LAX] += 0.6 * g2 * env;
            t[LEL] += 0.6 * g2 * env;
            t[LAZ] += 0.15 * g2 * env;
          }
        }
      } else if (gesture === 'volley') {
        // The tall side of the arc is above the head, a missed attempt still
        // lands on both feet. beat is time within the attempt, in [0,1].
        const up = Math.sin(Math.PI * beat);
        t[HDX] = -0.254 - 0.182 * up;
        t[RAX] = 2.39 + 0.53 * up;
        t[REL] = 0.23 + 0.05 * up;
        t[RAZ] = 0.297;
        t[LAX] = 0.41 + 0.376 * up;
        t[LAZ] = -0.569;
        t[SPZ] = 0.164 * up;
        t[JUMP] = 0.129 * up;
        t[MOUTH] = 0.612 * up;
      } else if (gesture === 'lever') {
        t[RAX] = 1.447 + 0.121 * beat;
        t[REL] = 0.239 + 0.112 * beat;
        t[RAZ] = 0.032;
        t[SPX] = 0.145 + 0.031 * beat;
        t[HDX] = -0.46;
        t[SPY] = -0.16;
        t[LAX] = 0.216;
        t[LEL] = 0.42;
      } else if (gesture === 'leap') {
        const up = Math.sin(beat * Math.PI);
        t[LHX] = 0.792 * up;
        t[RHX] = -0.405 * up;
        t[LKN] = up * 0.605;
        t[RKN] = up * 0.961;
        t[LAX] = -0.64 * up;
        t[RAX] = 1.63 * up;
        t[LEL] = 0.559 * up;
        t[REL] = 0.52 * up;
        t[MOUTH] = up * 0.226;
        t[SPX] = 0.104 * up;
      } else if (gesture === 'throw') {
        const toss = smooth(Math.min(1, beat * 1.52));
        t[RAX] = 2.89 - 1.74 * toss;
        t[REL] = 0.541 - 0.456 * toss;
        t[RAZ] = 0.51 - 0.417 * toss;
        t[LAX] = 0.918 - 0.75 * toss;
        t[SPX] = -0.08 + 0.267 * toss;
        t[SPY] = 0.284 - 0.637 * toss;
        t[LHX] = 0.171;
        t[LKN] = 0.336;
      } else if (gesture === 'snuggle') {
        t[LAX] = t[RAX] = 1.39;
        t[LEL] = t[REL] = 0.655;
        t[LAZ] = -0.51;
        t[RAZ] = 0.51;
        t[SPX] = 0.13;
        t[HDX] = 0.127;
        t[SMILE] = 0.92;
        t[BLINK] = 0.83;
      } else if (gesture === 'high-five') {
        const left = beat < 0;
        t[left ? LAX : RAX] = 2.313;
        t[left ? LEL : REL] = 0.187;
        t[left ? LAZ : RAZ] = beat * 0.648;
        t[SMILE] = 0.874;
      } else {
        const seesaw = gesture === 'see',
          push = gesture === 'push';
        const slide = gesture === 'chute',
          scoop = gesture === 'scoop';
        const legs = gesture === 'rail' ? 1.432 : seesaw ? 1.018 : push ? 1.441 + 0.225 * beat : scoop ? 1.736 : 1.49;
        t[LHX] = legs;
        t[RHX] = legs;
        const open = seesaw ? 0.367 : scoop ? 0.21 : 0.061;
        t[LHZ] = open;
        t[RHZ] = -open;
        const knee = slide ? 0.192 : scoop ? 1.088 : push ? 1.15 - 0.72 * beat : 1.376;
        t[RKN] = t[LKN] = knee;
        t[SPX] = seesaw ? 0.158 : scoop ? 0.29 - 0.148 * Math.cos(beat) : push ? beat * 0.17 : -0.038;
        t[SPY] = 0;
        t[HDX] = scoop ? 0.208 : -0.117;
        t[SMILE] = 0.89;
        t[MOUTH] = 0.113;
        t[LAX] = t[RAX] = push ? 1.152 : seesaw ? 0.896 : slide ? 1.731 : 0.433;
        t[LAZ] = push ? -0.097 : slide ? 1.37 : 0.031;
        t[RAZ] = -t[LAZ]!;
        t[LEL] = t[REL] = push ? 1.491 : seesaw ? 0.53 : 0.307;
        if (gesture === 'rail') {
          // Settle on the moving cushion and wave out of the coach.
          const wave = beat < 2.4 ? Math.sin((Math.PI * beat) / 2.4) ** 2 : 0;
          t[SPX] = 0.061;
          t[SPY] = -0.19 * wave;
          t[HDX] = 0.13;
          t[HDY] = -0.29 * wave + 0.17 * Math.sin(beat * 2.094);
          t[REL] = 0.65 + wave * 0.58;
          t[RAX] = 0.51 + 1.43 * wave;
          t[RAZ] = (0.73 + 0.31 * Math.sin(beat * 12.2)) * wave;
          t[LAX] = 0.58;
          t[LEL] = 0.42;
          t[SMILE] = 0.74 + wave * 0.25;
        }
        if (scoop) {
          t[RAX] = 0.25 + 0.649 * Math.cos(beat);
          t[REL] = 0.598 + 0.421 * Math.sin(beat);
          t[LAX] = 0.45 + 0.315 * Math.sin(beat);
        }
        // Anchor the pelvis to the cushion, regardless of the proportions
        // of the selected hero. Knees and toes are free to move below it.
        const drop = L1 + L2 - L1 * Math.cos(legs) - L2 * Math.cos(legs - knee);
        t[HIPY] = 0.552 - D.hipY + drop;
        t[HPZ] = 0;
      }
    }
    // A held personal prop moves with the chest. Keep its grip steady through
    // speech and walking. Free the hands for play, tools and explicit actions.
    if (
      !kind &&
      (!gesture || gesture === 'stretch' || gesture === 'tend' || gesture === 'chat') &&
      (clip === 'idle' || clip === 'walk' || clip === 'talk' || clip === 'look' || clip === 'calm' || clip === 'wave')
    ) {
      const l = parts.holdL,
        r = parts.holdR;
      if (l) {
        t[LAX] = l[0];
        t[LAY] = l[1];
        t[LAZ] = -restOut + (l[3] ?? 0);
        t[LEL] = l[2];
      }
      if (r) {
        t[RAX] = r[0];
        t[RAY] = r[1];
        t[RAZ] = restOut - (r[3] ?? 0);
        t[REL] = r[2];
      }
    }
    // blink + clip-independent expression bits
    t[BLINK] = Math.min(1, t[BLINK]! + blinkAt(time, seed));
    if (clip === 'fish' || clip === 'swing' || clip === 'attack') t[BLINK] = Math.min(1, t[BLINK]! * 0.8);
    if (!hq) t[MOUTH] = t[MOUTH]! * 0.8;
    // tool twitch affects the held arm for fish; fold into REL
    bl.finish();
    apply(time, ra, viewYaw);
    if (kind === 'bow') {
      bowPose ??= new BowPose(toolHolder, mats.matte);
      bowPose.set(
        clip === 'swing' || clip === 'attack',
        ph,
        toolHolder,
        hips,
        spine,
        shL,
        elL,
        shR,
        elR,
        D.arm1,
        D.arm2,
        parts.shortBow,
      );
    } else bowPose?.hide();
  }

  function swing(kind: ToolKind | null, ph: number, ra: number): void {
    const wind = smooth(ph / 0.3);
    const strike = sat((ph - 0.3) / 0.22);
    const sk = strike * strike * (3 - 2 * strike);
    const rec = smooth((ph - 0.6) / 0.4);
    // 0 at rest -> 1 wound up -> 0 follow-through (ends at rest so the clip joins idle)
    const w = wind * (1 - sk);
    const f = sk * (1 - rec);
    t[LEL] += 0.2;
    t[LAX] += -0.2 * w + 0.3 * f;
    t[SMILE] += -0.3;
    t[BROW] += -0.3 * f;
    t[MV] = 0;
    // a firm stance: front knee bends into the strike
    t[LHX] += 0.1 + 0.55 * f - 0.1 * w;
    t[RHX] += -0.2 * w - 0.25 * f;
    t[LKN] += 0.15 + 0.5 * f + 0.1 * w;
    t[RKN] += 0.2 + 0.2 * f;
    t[HRX] += 0.1 * f;
    t[HDX] += -0.05 * f;
    switch (kind) {
      case 'sword': {
        // a diagonal slash: up and back to the right, down and across to the left
        t[RAX] += 1.9 * w + 0.5 * f;
        t[RAZ] += -0.7 * w + 0.4 * f;
        t[REL] += 0.8 * w + 0.15 * f;
        t[SPY] += -0.7 * w + 0.8 * f;
        t[HRY] += -0.25 * w + 0.35 * f;
        t[SPX] += 0.28 * f - 0.12 * w;
        t[SPZ] += 0.2 * w - 0.15 * f;
        t[RAY] += -0.5 * w + 0.6 * f;
        break;
      }
      case 'axe':
      case 'pick': {
        // overhead chop
        t[RAX] += 2.5 * w + 0.35 * f;
        t[REL] += 0.35 * w + 0.1 * f;
        t[LAX] += 1.9 * w - 0.4 * f;
        t[LEL] += 0.6 * w;
        t[LAZ] += -0.35 * w;
        t[SPX] += -0.22 * w + 0.5 * f;
        t[HRX] += 0.15 * f;
        t[HDX] += 0.1 * f;
        t[LKN] += 0.2 * f;
        break;
      }
      case 'spade': {
        // lift, then press down with the foot
        t[RAX] += 0.95 * w - 0.1 * f;
        t[REL] += 0.35 * w;
        t[LAX] += 0.75 * w;
        t[LEL] += 0.7 * w;
        t[LAZ] += -0.15;
        t[SPX] += -0.1 * w + 0.45 * f;
        t[HRX] += 0.1 * f;
        t[RKN] += 0.6 * f;
        t[RHX] += 0.5 * f;
        t[RFT] += -0.3 * f;
        break;
      }
      case 'rod': {
        // cast: rod back over the shoulder, then a flick forward
        t[RAX] += 1.1 * w + 0.0 * f;
        t[REL] += 0.4 * w - 0.3 * f;
        t[LAX] += 0.6 * w;
        t[LEL] += 0.8 * w;
        t[SPX] += -0.1 * w + 0.22 * f;
        t[SPY] += -0.15 * w + 0.15 * f;
        break;
      }
      case 'bow': {
        // Lead with the left shoulder. BowPose deals with both elbows
        // once the pose blender has settled the hips and spine.
        const aim = smooth(ph / 0.25) * (1 - smooth((ph - 0.66) / 0.34));
        t[LAX] = 1.36;
        t[LEL] = 0.14;
        t[RAZ] = -0.38 * aim;
        t[REL] = 0.54 + 0.85 * aim;
        t[RAX] = 0.36;
        t[SPY] = -0.78 * aim;
        t[HDY] = 0.8 * aim;
        t[HRY] = -0.11 * aim;
        break;
      }
      default: {
        // bare-handed shove
        t[LAX] += 1.2 * f;
        t[RAX] += 1.2 * f;
        t[SPX] += 0.3 * f;
        break;
      }
    }
    if (kind && kind !== 'bow') {
      // arm angles above are additions to the carried pose: add the held-pitch baseline back
      const base = kind === 'sword' ? 0.1 : kind === 'rod' ? 0.8 : kind === 'spade' ? -0.2 : 1.1;
      const m = MOUNT[kind][0] - base;
      t[RAX] += m * 0.45;
      t[REL] += m * 0.55;
    } else if (kind === 'bow') {
      // keep the bow arm on its aim pose even at phase 0 (already set absolutely)
    }
    void ra;
  }

  function lunge(ph: number, ra: number): void {
    const wind = smooth(ph / 0.3);
    const strike = sat((ph - 0.3) / 0.2);
    const rec = smooth((ph - 0.55) / 0.45);
    const w = wind * (1 - strike);
    const f = strike * (1 - rec);
    t[SPX] += -0.25 * w + 0.5 * f;
    t[HDX] += 0.1 * f;
    t[HPZ] += (-0.06 * w + 0.12 * f) * ra;
    t[LAX] += 2.2 * f - 0.6 * w;
    t[RAX] += 2.0 * f - 0.6 * w;
    t[LAZ] += 0.3 * w + 0.1 * f;
    t[RAZ] += -0.3 * w - 0.1 * f;
    t[LEL] += 0.2 + 0.7 * w;
    t[REL] += 0.2 + 0.7 * w;
    t[LHX] += 0.6 * f - 0.2 * w;
    t[RHX] += -0.35 * f;
    t[LKN] += 0.4 * f + 0.2;
    t[RKN] += 0.3 * f + 0.2;
    t[MV] = 0;
  }

  const lieY = 0.16;
  const wind = { x: 0 };
  void wind;
  function apply(time: number, ra: number, viewYaw: number): void {
    const lie = c[LIE]!;
    // legs
    const aL = c[LHX]!;
    const aR = c[RHX]!;
    const kL = c[LKN]!;
    const kR = c[RKN]!;
    hpL.rotation.set(-aL, 0, c[LHZ]!);
    hpR.rotation.set(-aR, 0, c[RHZ]!);
    knL.rotation.set(kL, 0, 0);
    knR.rotation.set(kR, 0, 0);
    // flat feet (relative to the ground), plus toe lift/push in the channel
    ftL.rotation.x = clamp(aL - kL + c[LFT]!, -0.9, 0.9);
    ftR.rotation.x = clamp(aR - kR + c[RFT]!, -0.9, 0.9);
    // plant the lowest foot on the floor
    const reachL = L1 * Math.cos(aL) + L2 * Math.cos(aL - kL);
    const reachR = L1 * Math.cos(aR) + L2 * Math.cos(aR - kR);
    const drop = L1 + L2 - Math.max(reachL, reachR);
    const gy = D.hipY - Math.max(0, drop) + c[HIPY]! + c[JUMP]!;
    hips.position.y = gy + (lieY - gy) * lie;
    hips.position.z = c[HPZ]! * (1 - lie);
    hips.rotation.set(c[HRX]! * (1 - lie) - 1.5708 * lie, c[HRY]!, c[HRZ]!);
    spine.rotation.set(c[SPX]! + parts.hunch * (1 - lie), c[SPY]!, c[SPZ]!);
    // A three-quarter portrait needs the opposite neck turn in profile.
    // Turn the neck continuously as the actor walks round a corner. The
    // body, feet and tool remain pointed along the direction of travel.
    let glance = 0;
    if (parts.headYaw) {
      const angle = root.rotation.y - viewYaw;
      glance = parts.headYaw * (Math.cos(angle) ** 4 - Math.sin(angle) ** 3) * (1 - lie);
    }
    if (parts.singleBody) {
      // Move the face and the silhouette together, including when talking.
      spine.rotation.x += 0.35 * c[HDX]!;
      spine.rotation.y += 0.64 * (c[HDY]! + glance);
      spine.rotation.z += 0.42 * c[HDZ]!;
    } else head.rotation.set(c[HDX]!, c[HDY]! + glance, c[HDZ]!);
    // arms
    const af = parts.armFwd * (1 - Math.min(1, Math.abs(c[LAX]!) * 0.5)) * (1 - lie);
    shL.rotation.set(-c[LAX]! - af, c[LAY]!, restOut + c[LAZ]!);
    shR.rotation.set(-c[RAX]! - af, c[RAY]!, -restOut + c[RAZ]!);
    elL.rotation.set(-c[LEL]!, 0, Math.max(0, c[WAVE]!));
    elR.rotation.set(-c[REL]!, 0, Math.min(0, c[WAVE]!));
    // face
    // The eye and closed lid are fitted to the curved face. Scaling the
    // open eye during a blink sinks one edge and lifts the other away.
    const closed = c[BLINK]! > 0.55;
    for (const m of eyes) m.visible = !closed;
    for (const m of lids) m.visible = closed;
    const mo = clamp(c[MOUTH]!, 0, 1);
    const sm = c[SMILE]!;
    const stretch = 0.12 * sm - 0.1 * mo;
    if (speech) mg.scale.set(1 + speech.stretch * stretch, speech.rest + (speech.open - speech.rest) * mo, 1);
    else mg.scale.set(1 + stretch, 0.4 + mo, 1);
    if (voice) {
      voice.visible = mo > 0.05;
      voice.scale.y = Math.min(1, mo * 3);
      voice.position.y = -(1 - voice.scale.y) * D.height * 0.009;
    }
    mg.rotation.z = 0;
    bg.position.y = parts.browAt[1] + 0.012 * c[BROW]!;
    bg.rotation.z = 0;
    // secondary motion: hair, cape, satchel, tails
    const mv = c[MV]!;
    const gust = 0.5 + 0.5 * Math.sin(time * 0.63) * Math.sin(time * 0.37 + 1.3);
    const lean = c[SPX]! + c[HRX]!;
    for (const ch of chains) {
      const d = ch.def;
      const n = ch.gs.length;
      for (let i = 0; i < n; i++) {
        const lag = i * 0.7;
        const s1 = Math.sin(time * d.freq + d.phase - lag);
        const s2 = Math.cos(time * d.freq * 0.81 + d.phase * 1.7 - lag);
        const amp = d.sway * (0.4 + 0.6 * (energy + mv)) * ra * (1 + i * 0.35);
        const streamV = d.stream * mv * (1 + i * 0.25) * (0.6 + 0.4 * ra);
        let rx = (i === 0 ? d.base[0] : 0) + streamV + lean * d.stream * 0.3 * (i === 0 ? 1 : 0);
        let rz = i === 0 ? d.base[1] : 0;
        if (d.axis !== 1) rx += amp * s1;
        if (d.axis !== 0) rz += amp * s2 * d.side;
        // a steady breeze from the left (+X), with gusts
        rz += d.side * d.wind * WIND_X * (0.3 + 0.7 * gust) * ra * (1 + i * 0.4);
        rx += d.wind * 0.25 * gust * ra * (1 + i * 0.3) - mv * 0.0;
        ch.gs[i]!.rotation.set(rx, 0, rz);
      }
    }
    // dizzy stars
    const dz = c[DIZ]!;
    diz.visible = dz > 0.5;
    if (diz.visible) diz.rotation.y = time * 3.2;
  }

  // initial neutral pose so a never-posed actor is sane
  pose('idle', 0, 0, null, false);

  return {
    root,
    pose,
    tris,
    draws: drawCount,
    toolDir(out: THREE.Vector3): THREE.Vector3 | null {
      if (!curTool) return null;
      root.updateMatrixWorld(true);
      toolHolder.getWorldQuaternion(_q);
      _v.set(0, 1, 0).applyQuaternion(_q);
      return out.copy(_v);
    },
    dispose(): void {
      root.removeFromParent();
      // the tool geometries are shared and cached: only the per-actor placeholders are ours
      toolMatte.geometry = phMatte;
      toolMetal.geometry = phMetal;
      toolGlow.geometry = phGlow;
      bowPose?.dispose();
      phMatte.dispose();
      phMetal.dispose();
      phGlow.dispose();
      toolHolder.visible = false;
    },
  };
}

function countDraws(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) n++;
  });
  return n;
}

import { MeshBuilder, onLastRelease } from './kit.ts';
let dizCache: THREE.BufferGeometry | null = null;
onLastRelease(() => {
  dizCache?.dispose();
  dizCache = null;
});
export function dizzyGeo(): THREE.BufferGeometry {
  if (dizCache) return dizCache;
  const b = new MeshBuilder();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    b.star([Math.cos(a) * 0.2, 0.02 * i, Math.sin(a) * 0.2], 0.05, 0.015, i === 1 ? 0xffe9a8 : 0xffd45c, {
      rot: [0, -a + Math.PI / 2, 0],
      ao: 0,
      mot: 0,
    });
  }
  dizCache = b.build('dizzy');
  return dizCache;
}
