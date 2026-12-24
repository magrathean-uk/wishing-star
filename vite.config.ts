import { cpSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import {addTerrain} from './tools/preview/terrain.ts';
import { buildId } from './tools/release/build-id.ts';
import { immutableManifest } from './tools/release/sw-manifest.ts';

/** Personal text stays outside the bundle: served in dev, copied beside the build, so Dad can edit it. */
function personalFile(): Plugin {
  let src: string;
  return {
    name: 'personal-file',
    apply: (_config, env) => env.mode !== 'three' && env.mode !== 'test' && env.mode !== 'guest',
    configResolved(config) {
      // The real names and letters go in a file that Git ignores. The tracked file is only the example.
      const local = resolve(config.root, 'src/data/personal.local.json');
      src = existsSync(local) ? local : resolve(config.root, 'src/data/personal.json');
    },
    configureServer(server) {
      server.middlewares.use('/personal.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(existsSync(src) ? readFileSync(src) : '{}');
      });
    },
    // Test and preview servers run closeBundle too. Only write alongside
    // an output bundle that the classic build has actually emitted.
    writeBundle(options) {
      if (options.dir && existsSync(src)) copyFileSync(src, resolve(options.dir, 'personal.json'));
    },
  };
}

/** The island models replace the sheets and backdrops used in classic.
 * Keep the shared web app icons and logo. Vite emits the
 * imported textures, fonts and cast portraits with their content hashes. */
function islandFiles(): Plugin {
  let root: string;
  let project: string;
  return {
    name: 'island-files',
    apply: (_config, env) => env.mode === 'three',
    config: (config) => ({ build: { copyPublicDir: false, outDir: config.build?.outDir ?? 'dist-3d' } }),
    configResolved(config) {
      root = config.publicDir;
      project=config.root;
    },
    async writeBundle(options) {
      if (!options.dir) throw new Error('Missing island build directory');
      const output = resolve(options.dir);
      for (const path of ['icons', 'manifest.webmanifest', 'assets/brand']) {
        cpSync(resolve(root, path), resolve(output, path), { recursive: true });
      }
      if(existsSync(resolve(project,'src/game/three/textures/astc'))) await addTerrain(project,output);
    },
  };
}

/** The class and guest games offer the compressed terrain maps, and the class game caches its fixed files. */
function hostedFiles(): Plugin {
  let outDir = resolve(import.meta.dirname, 'dist');
  let project = import.meta.dirname;
  let guest = false;
  return {
    name: 'hosted-files',
    apply: (_config, env) => env.command === 'build' && env.mode !== 'three',
    enforce: 'post',
    configResolved(config) {
      if (config.mode === 'guest' && config.env.VITE_REQUIRE_PLAYERS === '1')
        throw new Error('Guest games cannot use the class roster');
      outDir = resolve(config.root, config.build.outDir);
      project = config.root;
      guest = config.mode === 'guest';
    },
    async writeBundle(options, bundle) {
      const players = process.env.VITE_REQUIRE_PLAYERS === '1';
      if (!players && !guest) return;
      const output = options.dir ? resolve(options.dir) : outDir;
      if (existsSync(resolve(project, 'src/game/three/textures/astc')))
        await addTerrain(project, output, ['index.html'], true);
      if (!players) return;
      const template = readFileSync(resolve(import.meta.dirname, 'tools/release/asset-sw.js'), 'utf8');
      const manifest = immutableManifest(bundle, output, (name) => readFileSync(resolve(output, name)));
      writeFileSync(resolve(output, 'sw.js'), template.replace('__ASSET_MANIFEST__', JSON.stringify(manifest)));
    },
  };
}

/** The page says which commit it was built from, so a report can name the build. */
function namedBuild(): Plugin {
  let root: string;
  return {
    name: 'named-build',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'star-build', content: buildId(root) }, injectTo: 'head' }],
  };
}

export default defineConfig({
  base: './',
  plugins: [namedBuild(), personalFile(), islandFiles(), hostedFiles()],
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 4000,
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'phaser', test: /node_modules[\\/]phaser/ }] } },
    },
  },
  // 20 s a test: the long planner tests (old saves, train rides, stations) take 4 to 7 s on a busy Mac and the 5 s
  // default failed them by load alone (29 Nov 2026)
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 20000 },
});
