// Draw a design review sheet from the actual rigs. Each panel starts with
// the original drawing for comparison. Nothing here ships in the game.
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { content } from '../../src/data/content.ts';
import { stageArtId } from '../../src/game/stageArt.ts';
import { studio } from './three-studio.ts';
import type { castSheet } from './three-turns.ts';

declare const Lens: { castSheet: typeof castSheet };
const names = new Map<string, string>();
for (const id of Object.keys({ ...content.chars, ...content.animals, ...content.mobs })) {
  const folder = stageArtId(id);
  if (!names.has(folder) || id === folder) names.set(folder, id);
}
names.set('grandad_xmas', 'grandad_xmas');
names.set('snow_golem', 'snow_golem');

const base = 'art/src/chars';
const folders = (await readdir(base, { withFileTypes: true }))
  .filter((f) => f.isDirectory())
  .map((f) => f.name)
  .sort();
const cast = await Promise.all(
  folders.map(async (name) => {
    const id = names.get(name);
    if (!id) throw Error('No game character uses ' + name);
    const original = await readFile(`${base}/${name}/idle_down_0.png`);
    return { id, name, original: original.toString('base64') };
  }),
);
const dir = 'test-results/three';
await mkdir(dir, { recursive: true });
await studio('tools/art/three-turns.ts', async (page) => {
  for (const [output, actors, cols] of [
    ['cast', cast, 5],
    ['heroes', Object.keys(content.heroes).map((id) => cast.find((actor) => actor.id === id)!), 2],
  ] as const) {
    const png = await page.evaluate(({ actors, cols }) => Lens.castSheet(actors, cols), { actors, cols });
    await writeFile(`${dir}/${output}.png`, Buffer.from(png, 'base64'));
    console.log(
      actors.length,
      'drawings compared with',
      actors.length * 3,
      'rendered views in',
      `${dir}/${output}.png`,
    );
  }
});
