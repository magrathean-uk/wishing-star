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

export class Equipment {
  private readonly parts: T.Mesh[] = [];
  private readonly material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.22 });
  private actor?: T.Group;
  private armour: string | null = null;
  private helm: string | null = null;
  private attach(m: Sculpture, joint: T.Object3D, scale: number): void {
    const mesh = new T.Mesh(bake(m), this.material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.scale.setScalar(scale);
    joint.add(mesh);
    this.parts.push(mesh);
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
    const size = neck.position.y / 0.36;
    const full = g.s.hero === 'ellie';
    if (helm && full) this.attach(helmet(helm), head, size);
    if (armour || (helm && !full)) this.attach(cuirass(armour, full ? null : helm), torso, size);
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
