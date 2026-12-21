import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { starters, starterPrint } from '../../src/game/three/printsPack.ts';
import { studio } from '../art/three-studio.ts';
import type { shoot } from '../art/starter-portraits.ts';

declare const Lens: { shoot: typeof shoot };

export async function renderPrints() {
  const originals = await studio('tools/art/starter-portraits.ts', (page) => page.evaluate(() => Lens.shoot()));
  const prints: Buffer[] = [];
  for (const image of originals) {
    const original = Buffer.from(image, 'base64');
    const { data, info } = await sharp(original)
      .webp({ lossless: true, effort: 3 })
      .toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 1080);
    assert.equal(info.height, 540);
    assert(data.length < 1024 * 1024);
    const pixels = (buf: Buffer) => sharp(buf).ensureAlpha().raw().toBuffer();
    assert((await pixels(original)).equals(await pixels(data)), 'Portrait encoding changed the pixels');
    prints.push(data);
  }
  assert.equal(prints.length, starters.length * 2);
  return prints;
}

export async function addPrints(prints: Buffer[], dir: string, name = 'index.html') {
  const hashes = prints.map((image) => createHash('sha256').update(image).digest('hex').slice(0, 12));
  assert.equal(new Set(hashes).size, starters.length * 2, 'Missing or duplicate portraits');
  const content = hashes.join(' ');
  await mkdir(join(dir, 'assets'), { recursive: true });
  for (const [i, bytes] of prints.entries()) {
    const path = starterPrint([starters[i >> 1]!, 'mum'], Boolean(i % 2), content);
    assert(path);
    const file = join(dir, path);
    try {
      await writeFile(file, bytes, { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      assert(bytes.equals(await readFile(file)), 'Unexpected portrait file');
    }
  }
  const page = join(dir, name);
  const html = await readFile(page, 'utf8');
  assert(html.includes('<head>') && !html.includes('<meta name="star-prints"'));
  await writeFile(page, html.replace('<head>', '<head><meta name="star-prints" content="' + content + '">'));
}
