// Rebuild the optional iPad texture set after changing the ground or foliage.
// Uses Arm astcenc 5.7.1. Set ASTCENC if it isn't already on PATH.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { surfaceKeys, surfaceSize } from '../../src/game/three/terrainCompression.ts';

const encoder = process.env.ASTCENC ?? 'astcenc';
const temp = await mkdtemp(join(tmpdir(), 'star-astc-'));
const root = 'src/game/three/textures';
const output = join(root, 'astc');
const source: Record<string, string> = {};
const input = join(temp, 'mip.png'),
  block = join(temp, 'mip.astc');
await mkdir(output, { recursive: true });
try {
  for (const key of surfaceKeys) {
    const name = surfaceSize(key) === 512 ? 'art/src/ground/' + key + '.png' : join(root, key + '.webp');
    const bytes = await readFile(name);
    const { width, height } = await sharp(bytes).metadata();
    assert.equal(width, surfaceSize(key));
    assert.equal(width, height);
    source[name] = createHash('sha256').update(bytes).digest('hex');
    // KTX 1, little endian, COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR.
    const h = Buffer.alloc(64);
    h.set([0xab, 0x4b, 0x54, 0x58, 0x20, 0x31, 0x31, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]);
    const levels = 1 + Math.floor(Math.log2(width));
    [0x04030201, 0, 1, 0, 0x93d0, 0x1908, width, height, 0, 0, 1, levels, 0].forEach((v, i) =>
      h.writeUInt32LE(v, 12 + i * 4),
    );
    const chunks = [h];
    for (let level = 0; level < levels; level++) {
      const w: number = width >> level;
      const image = sharp(bytes);
      // Filter the mips in linear light with premultiplied alpha. Keep the
      // original texel layout, including the apron around each atlas cell.
      if (level) image.pipelineColourspace('scrgb').resize(w, w).toColourspace('srgb');
      await image.png().toFile(input);
      execFileSync(encoder, ['-cs', input, block, '4x4', '-thorough', '-j', '4', '-silent']);
      const file = await readFile(block);
      const size = 16 * Math.ceil(w / 4) ** 2;
      assert.equal(file.readUInt32LE(), 0x5ca1ab13);
      assert.equal(file.readUIntLE(7, 3), w);
      assert.equal(file.readUIntLE(10, 3), w);
      assert.equal(file.byteLength, size + 16);
      const n = Buffer.alloc(4);
      n.writeUInt32LE(size);
      chunks.push(n, file.subarray(16));
    }
    const data = Buffer.concat(chunks);
    await writeFile(join(output, key + '.ktx'), data);
    console.log(key, levels, 'levels', data.length, 'bytes');
  }
  await writeFile(join(output, 'sources.json'), JSON.stringify(source, null, 2) + '\n');
} finally {
  await rm(temp, { recursive: true, force: true });
}
