import { star } from '../decoration.ts';
import { Sculpture } from '../sculpt.ts';

const brass = 0xc67e2e,
  gold = 0xf7bc4b,
  sparkle = 0xffea98,
  red = 0xc32436,
  sky = 0x74d6db;

export function treasure(id: string): Sculpture | null {
  const m = new Sculpture();
  switch (id) {
    case 'treasure_crown':
      m.curve(gold, 0, 0, 0, [0.264, 0, 0.29, 0, 0.316, 0.201, 0.296, 0.188, 0.264, 0], 30);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6,
          x = Math.sin(a),
          z = Math.cos(a),
          high = i % 2 === 0;
        m.point(high ? gold : brass, 0.298 * x, 0.245, 0.298 * z, 0.092, high ? 0.31 : 0.18);
        m.orb(sparkle, 0.298 * x, high ? 0.393 : 0.329, 0.298 * z, 0.038);
        m.orb(brass, 0.309 * x, 0.105, 0.309 * z, 0.065);
        m.orb(high ? red : sky, 0.334 * x, 0.104, 0.334 * z, 0.051);
      }
      m.ring(sparkle, 0, 0.021, 0, 0.295).rotation.x = Math.PI * 0.5;
      break;
    case 'treasure_goblet':
      m.curve(
        0xb4c7d7,
        0,
        0,
        0,
        [
          0, 0.018, 0.224, 0, 0.224, 0.049, 0.081, 0.097, 0.047, 0.178, 0.047, 0.312, 0.139, 0.393, 0.237, 0.548, 0.242,
          0.736, 0.224, 0.73, 0.19, 0.587, 0.088, 0.452, 0, 0.436,
        ],
        22,
      );
      m.orb(gold, 0, 0.262, 0, 0.076);
      m.ring(gold, 0, 0.711, 0, 0.241).rotation.x = Math.PI / 2;
      m.ring(brass, 0, 0.045, 0, 0.218).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) m.ring(0xc3cfd9, s * 0.248, 0.545, 0, 0.121).scale.set(0.146, 0.17, 0.24);
      break;
    case 'treasure_ring':
      m.ring(gold, 0, 0, 0, 0.332).scale.z = 0.811;
      m.soft(brass, 0, 0.333, 0, 0.261, 0.091, 0.198);
      m.orb(0x5fd7dd, 0, 0.414, 0, 0.123, 0.094, 0.106);
      for (const sign of [-1, 1]) {
        m.orb(sparkle, 0.112 * sign, 0.382, 0, 0.04);
        m.orb(gold, 0.168 * sign, 0.309, 0, 0.066);
      }
      m.rotation.x = -0.22;
      break;
    case 'shell_pink':
    case 'treasure_shell':
      for (let i = -5; i <= 5; i++) {
        const t = i * 0.207,
          c =
            id === 'shell_pink'
              ? i % 2
                ? 0xd55e77
                : 0xf7949b
              : [0xe0717e, 0xf4a95d, 0xeaca72, 0x5ec5ae, 0x729ee3, 0xb68cd0][Math.floor((i + 5) / 2)]!;
        m.orb(c, Math.sin(t) * 0.207, Math.cos(t) * 0.207, 0.066 * Math.cos(t), 0.063, 0.263, 0.074).rotation.z = -t;
      }
      m.orb(0xffdac0, 0, -0.033, 0.01, 0.136, 0.062, 0.074);
      break;
    case 'shell_spiral':
      for (let i = 0; i < 28; i++) {
        const a = i * 0.45,
          r = 0.327 - i * 0.0116;
        m.orb(i % 3 === 0 ? 0xc88048 : 0xf1c28e, r * Math.sin(a), r * Math.cos(a), 0.011 * i, 0.137 - 0.0036 * i);
      }
      break;
    case 'starfish':
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5;
        m.orb(0xe56137, 0.15 * Math.sin(a), 0.15 * Math.cos(a), 0, 0.084, 0.219, 0.065).rotation.z = -a;
        for (let j = 1; j <= 3; j++) m.orb(0xffc278, 0.086 * j * Math.sin(a), 0.086 * j * Math.cos(a), 0.064, 0.019);
      }
      m.orb(0xfb8343, 0, 0, 0, 0.125, 0.125, 0.083);
      break;
    case 'key_piece':
      m.ring(gold, 0, 0.175, 0, 0.144).scale.z = 0.36;
      m.post(brass, 0, -0.124, 0, 0.034, 0.351);
      m.post(sparkle, 0, 0.012, 0, 0.061, 0.044);
      for (const y of [-0.277, -0.171]) m.box(gold, 0.06, y, 0, 0.156, 0.051, 0.053);
      m.rotation.z = -0.537;
      break;
    case 'shard':
      m.point(gold, 0, 0.202, 0, 0.17, 0.422);
      m.point(0xe07d27, 0, -0.186, 0, 0.174, 0.412).rotation.x = Math.PI;
      m.add(star(sparkle, 0.083, 4, true).translateZ(0.168));
      break;
    case 'wishing_star':
      m.add(
        star(brass, 0.417, 5),
        star(gold, 0.373, 5, true).translateZ(0.051),
        star(sparkle, 0.276, 5, true).translateZ(0.091),
      );
      m.orb(0xfff2c5, 0, 0, 0.137, 0.096, 0.096, 0.037, true);
      break;
    default:
      return null;
  }
  return m;
}
