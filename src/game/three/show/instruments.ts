// The position of a key, the finger reaching it and the light under the
// finger share the same stage coordinates. The recordings supply all sound.
import * as T from 'three';
import type { Song } from '../../../core/concert.ts';
import { smooth } from '../cast/kit.ts';

export const rackX = 2.605,
  rackZ = 0.85,
  rackYaw = 0.21,
  rackHeight = 1.425,
  rackBase = 0.018;
const sections = {
  golden: [
    [4, 28],
    [196, 236],
  ],
  'soda-pop': [
    [5, 32],
    [79, 110],
    [166, 195],
  ],
  takedown: [
    [8, 40],
    [116, 148],
    [247, 279],
  ],
} as const;

export function atInstrument(song: Song, b: number, slot: number) {
  if (!slot) return 0;
  // Allow four beats to step backwards and round the stand in either direction.
  for (const [start, end] of sections[song.id]) {
    if (b > start && b < end) return smooth(Math.min(b - start, end - b) * 0.25);
  }
  return 0;
}
const keys = [
  [2, 1, 3, 4, 2, 4, 3, 1],
  [7, 9, 8, 10, 7, 8, 9, 10],
];
const pads = [
  [9, 4, 5, 8, 9, 1, 8, 5],
  [6, 11, 2, 10, 7, 6, 3, 10],
];

function keyX(side: number, index: number) {
  return side < 0 ? (index - 5.5) * 0.053 : ((index % 4) - 1.5) * 0.15;
}
function keyZ(side: number, index: number) {
  return side < 0 ? 0.123 : (Math.floor(index / 4) - 1) * 0.104;
}

export class Note {
  readonly target = new T.Vector3();
  readonly light = new T.Vector3();
  pulse = 0;
  set(side: number, sign: number, b: number, reduced: boolean) {
    const row = (side < 0 ? keys : pads)[sign > 0 ? 1 : 0]!;
    const phase = b + (sign < 0 ? 0.5 : 0);
    const beat = Math.floor(phase),
      u = phase - beat;
    const a = row[beat % row.length]!,
      c = row[(beat + 1) % row.length]!;
    const p = smooth((u - 0.1) / 0.8);
    const lift = (reduced ? 0.053 : side < 0 ? 0.096 : 0.138) * Math.sin(p * Math.PI);
    const angle = -side * rackYaw;
    const co = Math.cos(angle),
      si = Math.sin(angle);
    const x = keyX(side, a),
      z = keyZ(side, a);
    const top = rackBase + rackHeight * (side < 0 ? 0.834 : 0.8325);
    this.light.set(side * rackX + co * x + si * z, top + 0.002, rackZ - si * x + co * z);
    const dx = (keyX(side, c) - x) * p,
      dz = (keyZ(side, c) - z) * p;
    this.target.set(
      this.light.x + co * dx + si * dz,
      top + (side < 0 ? 0.0185 : 0.017) + lift,
      this.light.z - si * dx + co * dz,
    );
    this.pulse = smooth(1 - u / 0.44);
  }
}

/** Four small key lights, batched independently of the painted consoles. */
export class KeyLights {
  private mesh = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({ color: 0xffde85, toneMapped: false }),
    4,
  );
  private note = new Note();
  private pivot = new T.Object3D();
  constructor(scene: T.Scene) {
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(this.mesh);
  }
  play(song: Song, b: number, reduced: boolean) {
    const m = this.mesh;
    m.count = 0;
    m.visible = !reduced && atInstrument(song, b, 1) > 0.97;
    if (!m.visible) return;
    const p = this.pivot;
    for (const side of [-1, 1]) {
      p.rotation.y = -side * rackYaw;
      for (const sign of [-1, 1]) {
        this.note.set(side, sign, b, reduced);
        const s = this.note.pulse;
        if (s < 0.01) continue;
        p.position.copy(this.note.light);
        p.scale.set((side < 0 ? 0.048 : 0.137) * s, 0.006, (side < 0 ? 0.07 : 0.088) * s);
        p.updateMatrix();
        m.setMatrixAt(m.count++, p.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
  }
}
