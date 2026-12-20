import * as T from 'three';
import { hash2 } from '../../../core/cond.ts';

interface Shard {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  roll: number;
  life: number;
  tint: number;
  size: number;
}

const limit = 194;
const tints = [0xffcd47, 0xff6851, 0x51dad3, 0x9c98ff, 0xffedb6];
export class Confetti {
  readonly root = new T.InstancedMesh(new T.OctahedronGeometry(1), new T.MeshBasicMaterial(), limit);
  private readonly bit = new T.Object3D();
  private readonly tint = new T.Color();
  private next = 0;
  private readonly parts: Shard[] = [];
  constructor() {
    this.root.frustumCulled = false;
    this.root.count = 0;
    this.root.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.root.setColorAt(0, this.tint);
  }
  burst(x: number, y: number, z: number, count = 13, speed = 2.05, colour = 0, size = 0.052): void {
    for (let i = 0; i < count; i++) {
      const j = this.next++ % limit;
      const a = j * 2.39996;
      const spread = speed * (0.36 + 0.56 * hash2(j, 0, 937));
      this.parts[j] = {
        x,
        y,
        z,
        vx: spread * Math.cos(a),
        vy: speed * (0.6 + hash2(j, 8, 876)),
        vz: spread * Math.sin(a),
        roll: 1.9 * i,
        life: 0.51 + 0.26 * hash2(j, i, 825),
        tint: colour || tints[j % tints.length]!,
        size: size * (0.67 + hash2(j, 34, 21) * 0.87),
      };
    }
  }
  advance(dt: number, reduced: boolean): void {
    const o = this.bit;
    let k = 0;
    for (const p of this.parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (reduced || p.life <= 0) continue;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += p.vy * dt - 4.9 * dt * dt;
      p.vy -= 9.8 * dt;
      p.roll += dt * (5 + p.vy);
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(p.roll, p.vz, p.roll * 2);
      const r = p.size * Math.min(1, p.life * 5.8);
      o.scale.set(r, r * 1.7, r * 0.4);
      o.updateMatrix();
      this.root.setMatrixAt(k, o.matrix);
      this.root.setColorAt(k++, this.tint.setHex(p.tint).multiplyScalar(1.58));
    }
    this.root.visible = k > 0;
    this.root.count = k;
    if (k) this.root.instanceMatrix.needsUpdate = this.root.instanceColor!.needsUpdate = true;
  }
  dispose() {
    this.root.geometry.dispose();
    this.root.material.dispose();
    this.root.dispose();
  }
}
