// Opt-in addition for a private preview only. Never put a recording in
// public/, the service worker, the normal Vite bundles or the saved game.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { setList } from '../../src/core/concert.ts';
import { trackFiles } from '../../src/game/show/album.ts';

export async function addAlbum(folder: string, page: string) {
  const recordings = await Promise.all(
    setList.map(async (song) => {
      const name = join(folder, song.title + '.mp3');
      const file = await stat(name);
      assert(file.isFile() && file.size > 10000 && file.size < 32 * 1024 * 1024, 'Check ' + song.title);
      const data = await readFile(name);
      assert(
        data.subarray(0, 3).toString() === 'ID3' || (data.readUInt16BE() & 0xffe0) === 0xffe0,
        'Expected MP3 audio',
      );
      return data;
    }),
  );
  const hashes = recordings.map((data) => createHash('sha256').update(data).digest('hex').slice(0, 12));
  assert.equal(new Set(hashes).size, setList.length, 'These must be three different songs');
  const content = hashes.join(' '),
    files = trackFiles(content);
  const original = await readFile(page, 'utf8');
  assert(original.includes('<head>') && !original.includes('<meta name="star-concert"'));
  const root = join(page, '..');
  await mkdir(join(root, 'assets'), { recursive: true });
  for (let i = 0; i < recordings.length; i++) {
    const path = join(root, files[i]!);
    try {
      await writeFile(path, recordings[i]!, { flag: 'wx', mode: 0o600 });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST' || !(await readFile(path)).equals(recordings[i]!)) throw err;
    }
  }
  await writeFile(page, original.replace('<head>', '<head><meta name="star-concert" content="' + content + '">'));
}
