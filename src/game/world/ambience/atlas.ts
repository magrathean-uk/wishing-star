import type Phaser from 'phaser';
import { generatedGraphics } from '../../denseCanvas.ts';

/** Shared, procedural sprites. Logical coordinates stay the same on high-density displays. */
export function ensureAmbientAtlas(scene: Phaser.Scene): string {
  const key = 'ambient-atlas';
  if (scene.textures.exists(key)) return key;
  generatedGraphics(scene, key, 256, 64, (g) => {
    g.fillStyle(0xffffff, 1).fillCircle(16, 16, 8);
    g.fillStyle(0xffffff, 0.14).fillCircle(48, 16, 15).fillCircle(48, 16, 10);
    g.fillStyle(0xffffff, 1).fillEllipse(80, 16, 24, 12);
    g.fillEllipse(112, 16, 14, 24);
    g.fillCircle(144, 16, 6);
    g.fillEllipse(176, 16, 4, 20);
    g.fillRect(192, 8, 24, 5);
    g.fillStyle(0xffffff, 0.12).fillTriangle(224, 32, 240, 0, 256, 32);
    g.lineStyle(2, 0xffffff, 0.8).lineBetween(8, 40, 17, 47).lineBetween(17, 47, 13, 58);
    g.lineBetween(40, 40, 49, 47).lineBetween(49, 47, 45, 58).lineBetween(49, 47, 57, 51);
    g.lineBetween(72, 40, 81, 47).lineBetween(81, 47, 77, 58).lineBetween(81, 47, 89, 51);
    g.lineBetween(77, 58, 90, 62).lineBetween(81, 47, 78, 36);
    g.fillStyle(0xffffff, 0.12).fillTriangle(96, 62, 112, 32, 128, 62);
    g.lineStyle(2, 0xffffff, 1).strokeCircle(144, 48, 11);
    g.fillStyle(0xffffff, 1).fillTriangle(176, 38, 180, 48, 176, 58).fillTriangle(176, 38, 172, 48, 176, 58);
    g.fillTriangle(166, 48, 176, 44, 186, 48).fillTriangle(166, 48, 176, 52, 186, 48);
  });
  const texture = scene.textures.get(key);
  for (const [i, name] of ['dot', 'soft', 'leaf', 'petal', 'flake', 'ember', 'streak', 'shaft'].entries())
    texture.add(name, 0, i * 32, 0, 32, 32);
  for (const [i, name] of ['crack1', 'crack2', 'crack3', 'ray', 'ring', 'star'].entries())
    texture.add(name, 0, i * 32, 32, 32, 32);
  return key;
}
