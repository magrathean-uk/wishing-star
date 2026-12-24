// Serve these optional assets beside the game. Do not inline an extra
// ten megabytes into the script or require them when playing from disk.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { surfaceKeys, surfacePaths, readSurface } from '../../src/game/three/terrainCompression.ts';

/** `hosted`: under the names that the class server and its cache keep for good. */
export async function addTerrain(repo: string, out: string, pages = ['index.html'], hosted = false) {
  const maps = join(repo, 'src/game/three/textures/astc');
  const images = await Promise.all(
    surfaceKeys.map(async (key) => {
      const bytes = await readFile(join(maps, key + '.ktx'));
      assert(
        readSurface(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
        'Invalid compressed texture ' + key,
      );
      return bytes;
    }),
  );
  const content = images
    .map((data) =>
      createHash('sha256')
        .update(data)
        .digest('hex')
        .slice(0, hosted ? 64 : 12),
    )
    .join(' ');
  const paths = surfacePaths(content);
  await mkdir(join(out, dirname(paths[0]!)), { recursive: true });
  for (const [index, path] of paths.entries()) {
    const file = join(out, path);
    try {
      await writeFile(file, images[index]!, { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      assert((await readFile(file)).equals(images[index]!), 'A terrain asset has unexpected contents');
    }
  }
  for (const name of pages) {
    const path = join(out, name);
    const html = await readFile(path, 'utf8');
    assert(html.includes('<head>') && !html.includes('<meta name="star-terrain"'));
    await writeFile(path, html.replace('<head>', '<head><meta name="star-terrain" content="' + content + '">'));
  }
}
