// Make a double-clickable preview. Keep it away from the normal website
// bundles and from anything in a personalised or hosted build.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '../..');
const local = (name: string) => resolve(root, name);
const utf8 = (name: string) => readFile(local(name), 'utf8');
const speed = process.argv.includes('--speed');
const notices = await Promise.all(
  [
    'LICENSE',
    'art/src/foley/CREDITS.txt',
    'node_modules/phaser/LICENSE.md',
    'node_modules/three/LICENSE',
    'node_modules/zzfx/LICENSE',
    'node_modules/@fontsource/nunito/LICENSE',
    'node_modules/@fontsource/fredoka/LICENSE',
  ].map(async (file) => file.split('/').slice(1, -1).join('/') + '\n' + (await utf8(file))),
);

const result = await build({
  root,
  configFile: false,
  envDir: false,
  publicDir: false,
  mode: 'three',
  base: './',
  // The speed check reuses one document in fresh frames for every visit.
  // The parent supplies each practice route in its frame name.
  define: {
    'import.meta.env.VITE_REQUIRE_PLAYERS': JSON.stringify(''),
    ...(speed && { 'location.search': 'window.name' }),
  },
  build: {
    write: false,
    target: 'es2023',
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { input: local('tools/preview/entry.ts'), output: { codeSplitting: false } },
  },
});
const built = Array.isArray(result) ? result[0] : result;
assert.ok(built && 'output' in built);
const main = built.output.find((f) => f.type === 'chunk' && f.isEntry);
const styles = built.output.find((f) => f.type === 'asset' && f.fileName.endsWith('.css'));
assert.ok(main?.type === 'chunk' && styles?.type === 'asset');
assert.deepEqual(
  built.output.filter((f) => f !== main && f !== styles).map((f) => f.fileName),
  [],
);
assert.deepEqual(main.imports, []);
// Rolldown can retain a reference to the entry itself in metadata when
// it has already turned the import into a resolved promise.
assert.deepEqual(
  main.dynamicImports.filter((file) => file !== main.fileName),
  [],
);
assert.ok(!main.code.includes(main.fileName.split('/').at(-1)!));
assert.ok(!Object.keys(main.modules).some((name) => name.endsWith('/personal.json')));
const addresses = await Promise.all(
  ['180', '192'].map(
    async (n) =>
      'data:image/png;base64,' + (await readFile(local('public/icons/icon-' + n + '.png'))).toString('base64'),
  ),
);
const html = (await utf8('index.html'))
  .replace(/ *<link rel="manifest".*\n/, '')
  .replace('icons/icon-180.png', addresses[0]!)
  .replace('icons/icon-192.png', addresses[1]!)
  .replace('</head>', () => '<style>' + styles.source + '</style>\n</head>')
  .replace(
    '</body>',
    () =>
      '<script type="text/plain" id="licences">' +
      notices.join('\n\n').replace(/<\/script/gi, '<\\/script') +
      '</script>\n</body>',
  )
  .replace(
    '<script type="module" src="/src/main.ts"></script>',
    () => '<script type="module">' + main.code.replace(/<\/script/gi, '<\\/script') + '</script>',
  );
assert.ok(html.includes(main.code) || html.includes(main.code.replace(/<\/script/gi, '<\\/script')));
assert.ok(!html.includes('src="/src/main.ts"'));
const output = process.argv.indexOf('--out-dir');
const out = output >= 0 ? resolve(process.argv[output + 1]!) : local('dist-3d-file');
await mkdir(out, { recursive: true });
let page = html;
if (speed) {
  const { quietPlayback } = await import('../bot/lib.ts');
  const quiet = html.replace(
    '<head>',
    () => `<head><script>parent.isolate(window);(${quietPlayback.toString()})();</script>`,
  );
  page = (await utf8('tools/preview/speed.html')).replace('__GAME_FILE__', () => Buffer.from(quiet).toString('base64'));
}
const file = resolve(out, speed ? 'Island-speed.html' : 'Amelia-3D.html');
await writeFile(file, page);
console.log('Local preview', file, Buffer.byteLength(page), 'bytes');
