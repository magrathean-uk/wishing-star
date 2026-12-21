import * as T from 'three';
import { worn } from '../../core/gear.ts';
import type { Game } from '../../core/types.ts';
import { star } from './decoration.ts';
import { bake, Sculpture } from './sculpt.ts';

const brass = 0xd99442,
  pale = 0xffdc88,
  dark = 0x302125;
function metal(id: string): number {
  return id.startsWith('diamond') ? 0x39c3c6 : id.startsWith('iron') ? 0x8ea1b6 : 0x8d4323;
}
export function helmet(id: string): Sculpture {
  const col = metal(id),
    m = new Sculpture();
  const shell = new T.SphereGeometry(0.204, 22, 9, 0, Math.PI * 2, 0, Math.PI * 0.495);
  const dome = new T.Mesh(shell, new T.MeshStandardMaterial({ color: col }));
  dome.position.set(0, 0.206, -0.01);
  dome.scale.set(1.032, 0.88, 1.118);
  m.add(dome);
  const rim = m.post(dark, 0, 0.204, -0.01, 0.216, 0.043);
  rim.scale.z *= 1.115;
  const band = m.post(brass, 0, 0.214, -0.01, 0.22, 0.028);
  band.scale.z *= 1.115;
  const crest = star(pale, 0.052);
  crest.position.set(0, 0.239, 0.236);
  m.add(crest);
  for (let i = 0; i < 15; i++) {
    const a = (Math.PI * i) / 14;
    m.orb(brass, 0, 0.21 + Math.sin(a) * 0.179, -0.01 + Math.cos(a) * 0.228, 0.023, 0.023, 0.027);
    const b = a * 2;
    m.orb(pale, Math.sin(b) * 0.217, 0.213, Math.cos(b) * 0.242 - 0.01, 0.008);
  }
  for (const s of [-1, 1]) {
    m.orb(col, s * 0.186, 0.129, 0.001, 0.042, 0.129, 0.11);
    m.orb(brass, s * 0.219, 0.131, 0.027, 0.021, 0.03, 0.02);
  }
  m.post(dark, 0, 0.391, -0.024, 0.039, 0.037);
  m.orb(0xbf3341, 0, 0.413, -0.067, 0.037, 0.048, 0.122).rotation.x = 0.26;
  // Tip the rim back about the temples, keeping the face visible from
  // both the playing angle and the portrait camera.
  m.rotation.x = -0.264;
  m.position.set(0, 0.024, 0.042);
  return m;
}
// Scale the metalwork from the actual bone lengths. Creatures and heroes
// with large ears or hats wear the helmet badge on their collar instead.
export function cuirass(armour: string | null, badge: string | null): Sculpture {
  const m = new Sculpture();
  if (armour) {
    const main = metal(armour);
    m.orb(main, 0, 0.156, 0.05, 0.182, 0.181, 0.129);
    for (let i = 0; i < 3; i++) {
      const strip = m.post(i === 2 ? brass : main, 0, 0.031 + i * 0.037, 0, 0.164 + i * 0.004, 0.032);
      strip.scale.z *= 0.931;
    }
    for (const s of [-1, 1]) {
      m.orb(dark, s * 0.188, 0.275, 0, 0.111, 0.097, 0.154);
      m.orb(main, s * 0.188, 0.305, 0, 0.119, 0.099, 0.155);
      const cuff = m.post(brass, s * 0.19, 0.275, 0, 0.121, 0.024);
      cuff.scale.z *= 1.31;
      cuff.rotation.z = -s * 0.18;
      m.orb(pale, s * 0.185, 0.315, 0.151, 0.016);
      for (let j = 0; j < 3; j++) m.orb(brass, s * (0.081 + j * 0.016), 0.206 + j * 0.033, 0.155 - j * 0.013, 0.012);
    }
  }
  const jewel = star(badge ? metal(badge) : pale, 0.069);
  const border = star(dark, 0.084);
  border.position.set(0, 0.207, 0.17);
  jewel.position.set(0, 0.207, 0.181);
  m.add(border, jewel);
  return m;
}

// The seven full helmets follow the same division as the original World
// renderer. Rim heights, radii and centres are measured in head-joint space.
// Heroes with their own hats or long ears wear the helmet as a chest crest.
type Fit = readonly [rim: number, halfWidth: number, rise: number, depth: number, centre: number];
const domes: Partial<Record<string, Fit>> = {
  ellie: [0.414, 0.37, 0.317, 0.382, -0.002],
  koala: [0.364, 0.315, 0.271, 0.286, 0],
  peppa: [0.392, 0.317, 0.203, 0.286, -0.002],
  hello_kitty: [0.403, 0.354, 0.195, 0.254, -0.006],
  kuromi: [0.439, 0.337, 0.208, 0.257, -0.007],
  gabby: [0.371, 0.322, 0.197, 0.329, -0.034],
  bob: [0.365, 0.337, 0.21, 0.253, -0.004],
};

// The same skeleton drives a slim school shirt and a round bear. Use the
// actual shoulder span and front of the painted torso for the breastplate.
// Shoulder guards sit over the sleeve joints. The boss clears coat buttons.
function suit(torso: T.Object3D, armour: string | null, crest: string | null): Sculpture {
  const chest = torso.getObjectByName('torso') as T.Mesh<T.BufferGeometry>;
  const arm = torso.getObjectByName('shoulderL')!.position;
  if (!chest.geometry.boundingBox) chest.geometry.computeBoundingBox();
  const front = chest.geometry.boundingBox!.max.z;
  const w = arm.x,
    h = arm.y;
  const fit = new Sculpture();
  const mid = h * 0.57,
    top = front + (armour ? 0.059 : 0.012);
  const r = Math.min(w * 0.354, h * 0.305, 0.087);
  if (armour) {
    const c = metal(armour);
    const rw = Math.max(w * 0.947, front * 0.934);
    // Upper and lower lobes overlap the backing. The lip is visible in profile.
    fit.orb(dark, 0, mid - 0.009, front * 0.659, rw, h * 0.665, front * 0.341 + 0.048);
    fit.orb(c, 0, mid, front * 0.678, rw * 0.985, h * 0.663, front * 0.322 + 0.06);
    fit.orb(brass, 0, h * 0.024, front * 0.46, rw * 0.806, h * 0.118, front * 0.574);
    const guard = Math.min(0.128, Math.max(0.089, 0.39 * w));
    for (const d of [-1, 1]) {
      fit.orb(dark, d * w, h * 0.92, 0, guard, guard * 0.81, guard * 1.24);
      fit.orb(c, d * w, h * 0.99, 0, guard * 1.03, guard * 0.826, guard * 1.27);
      const band = fit.post(brass, d * w, h * 0.91, 0, guard * 1.044, 0.021);
      band.scale.z *= 1.259;
      band.rotation.z = -d * 0.14;
      fit.orb(pale, d * w, h, 1.25 * guard, 0.0135);
      for (let i = 0; i < 3; i++) {
        const a = 0.35 + i * 0.284;
        fit.orb(brass, d * rw * 0.69 * Math.cos(a), mid + h * 0.515 * Math.sin(a), front * 0.927 + 0.033, 0.0112);
      }
    }
  }
  const rim = star(dark, r * 1.23),
    ring = star(brass, r * 1.092),
    jewel = star(crest ? metal(crest) : pale, r * 0.92);
  rim.position.set(0, mid, top);
  ring.position.set(0, mid, top + 0.009);
  jewel.position.set(0, mid, top + 0.018);
  fit.add(rim, ring, jewel);
  return fit;
}

export class Equipment {
  private readonly parts: T.Mesh[] = [];
  private readonly material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.22 });
  private actor?: T.Group;
  private armour: string | null = null;
  private helm: string | null = null;
  private attach(m: Sculpture, joint: T.Object3D, name: string): T.Mesh {
    const mesh = new T.Mesh(bake(m), this.material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = name;
    joint.add(mesh);
    this.parts.push(mesh);
    return mesh;
  }
  update(g: Game, actor: T.Group): void {
    const helm = worn(g, 'helmet'),
      armour = worn(g, 'armour');
    if (actor === this.actor && this.armour === armour && this.helm === helm) return;
    this.clear();
    this.actor = actor;
    this.armour = armour;
    this.helm = helm;
    if (!helm && !armour) return;
    const neck = actor.getObjectByName('neck');
    const head = actor.getObjectByName('head');
    const torso = actor.getObjectByName('spine');
    if (!torso || !neck || !head) return;
    const dome = domes[g.s.hero];
    if (helm && dome) {
      const [rim, w, rise, d, z] = dome;
      const mesh = this.attach(helmet(helm), head, 'helmet');
      mesh.scale.set(w / 0.22, rise / 0.18, d / 0.245);
      mesh.position.set(0, rim - 0.22 * mesh.scale.y, z + 0.022 * mesh.scale.z);
    }
    const crest = dome ? null : helm;
    if (armour || crest) this.attach(suit(torso, armour, crest), torso, armour ? 'armour' : 'crest');
  }
  private clear(): void {
    for (const m of this.parts) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.parts.length = 0;
    this.actor = undefined;
  }
  dispose(): void {
    this.clear();
    this.material.dispose();
  }
}
