// Bundle an iPad playtest with a separate, read-only frame-rate check.
import { execFileSync } from 'node:child_process';
import { addTerrain } from './terrain.ts';
import { addAlbum } from './album.ts';
import { chmod, copyFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const output = process.argv.indexOf('--out-dir');
const dir = output >= 0 ? resolve(process.argv[output + 1]!) : resolve('dist-3d-ipad');
for (const flags of [[], ['--speed']]) {
  execFileSync(process.execPath, [join(import.meta.dirname, 'file.ts'), '--out-dir', dir, ...flags], {
    stdio: 'inherit',
  });
}
await addTerrain(join(import.meta.dirname, '../..'), dir, ['Amelia-3D.html', 'Island-speed.html']);
// The optional studio step uses a local browser. Ordinary builds also
// work on hosts without a GPU or a browser installation.
if (process.argv.includes('--portraits')) {
  const { renderPrints, addPrints } = await import('./prints.ts');
  await addPrints(await renderPrints(), dir, 'Amelia-3D.html');
}
const album = process.argv.indexOf('--album');
if (album >= 0) await addAlbum(resolve(process.argv[album + 1]!), join(dir, 'Amelia-3D.html'));
const play = join(dir, 'Play on iPad.command');
const measure = join(dir, 'Check iPad speed.command');
await copyFile(join(import.meta.dirname, 'ipad.command'), play);
await copyFile(join(import.meta.dirname, 'Play on iPad.txt'), join(dir, 'Play on iPad.txt'));
await writeFile(measure, `#!/bin/zsh\nexec "\${0:A:h}/Play on iPad.command" --check "$@"\n`);
for (const file of [play, measure]) await chmod(file, 0o755);
