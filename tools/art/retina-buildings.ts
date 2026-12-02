// Rebuild the ten optional exterior frames from the original masters.
// WS_MASTERS points at the checkout holding art/masters. Give an empty scratch directory.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const scratch = process.argv[2] ? resolve(process.argv[2]) : '';
if (!scratch || (existsSync(scratch) && readdirSync(scratch).length))
  throw new Error('Give an empty scratch directory');
if (!process.env.WS_MASTERS) throw new Error('Set WS_MASTERS to the checkout holding the original masters');

const ids = ['greenhouse', 'villager_house_a', 'villager_house_b', 'lighthouse', 'lookout'];
const names = ids.flatMap((id) => [id, `${id}_snow`]);
const sources = join(scratch, 'sources');
mkdirSync(sources, { recursive: true });
execFileSync(process.execPath, [join(root, 'tools/art/world.ts'), 'hd', ids.join(',')], {
  env: { ...process.env, WS_HD_OUTPUT: sources },
  stdio: 'inherit',
});

type Sheet = {
  img: string;
  w: number;
  h: number;
  frames: Record<string, [number, number, number, number]>;
  optional?: boolean;
};
type Index = { k: number; minLines: number; pages: Record<string, Sheet[]> };
const target = join(root, 'public/assets/hd');
const index = JSON.parse(readFileSync(join(target, 'index.json'), 'utf8')) as Index;
const additions: { page: string; source: string; sheet: Sheet }[] = [];
for (const name of names) {
  const sourceDir = join(scratch, name, 'source');
  const packDir = join(scratch, name, 'packed');
  mkdirSync(sourceDir, { recursive: true });
  copyFileSync(join(sources, `${name}.png`), join(sourceDir, `${name}.png`));
  execFileSync(process.execPath, [join(root, 'tools/art/packHd.ts'), '--src', sourceDir, '--out', packDir], {
    stdio: 'inherit',
  });
  const packed = JSON.parse(readFileSync(join(packDir, 'index.json'), 'utf8')) as Index;
  const pages = Object.entries(packed.pages);
  if (packed.k !== index.k || packed.minLines !== index.minLines || pages.length !== 1 || pages[0]![1].length !== 1)
    throw new Error(`${name}: unexpected packed atlas`);
  const [page, sheets] = pages[0]!;
  const sheet = sheets[0]!;
  if (Object.keys(sheet.frames).length !== 1 || !sheet.frames[name]) throw new Error(`${name}: frame did not pass`);
  const filename = `${page}@2-building-${name}.webp`;
  const previous = (index.pages[page] ?? []).filter((entry) => entry.img === filename);
  if (previous.some((entry) => !entry.optional || Object.keys(entry.frames).join() !== name))
    throw new Error(`${name}: destination is used by another sheet`);
  if ((index.pages[page] ?? []).some((entry) => entry.img !== filename && entry.frames[name]))
    throw new Error(`${name}: already present on another HD sheet`);
  additions.push({ page, source: join(packDir, sheet.img), sheet: { ...sheet, img: filename, optional: true } });
}
// Validate every source and pack before changing the shipped index.
for (const { page, source, sheet } of additions) {
  copyFileSync(source, join(target, sheet.img));
  index.pages[page] = [...(index.pages[page] ?? []).filter((entry) => entry.img !== sheet.img), sheet];
}
writeFileSync(join(target, 'index.json'), `${JSON.stringify(index)}\n`);
console.log(`Installed ${additions.length} optional building sheets.`);
