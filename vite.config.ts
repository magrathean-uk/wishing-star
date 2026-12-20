import { cpSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { immutableManifest } from './tools/release/sw-manifest.ts';

/** Personal text stays outside the bundle: served in dev, copied beside the build, so Dad can edit it. */
function personalFile(): Plugin {
  const src = resolve(import.meta.dirname, 'src/data/personal.json');
  let outDir: string | undefined;
  return {
    name: 'personal-file',
    apply: (_config, env) => env.mode !== 'three',
    configResolved(config) {
      // Test and preview servers also run closeBundle on shutdown. Only
      // a real build should ever copy text into its output directory.
      outDir = config.command === 'build' && config.build.write && config.mode !== 'test'
        ? resolve(config.root, config.build.outDir)
        : undefined;
    },
    configureServer(server) {
      server.middlewares.use('/personal.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(existsSync(src) ? readFileSync(src) : '{}');
      });
    },
    closeBundle() {
      if (outDir && existsSync(src) && existsSync(outDir)) copyFileSync(src, resolve(outDir, 'personal.json'));
    },
  };
}

/** The island models replace the sheets and backdrops used in classic.
 * Keep the shared item icons, web app icons and logo. Vite emits the
 * imported textures, fonts and cast portraits with their content hashes. */
function islandFiles(): Plugin {
  let root: string;
  return {
    name: 'island-files',
    apply: (_config,env) => env.command==='build' && env.mode==='three',
    config: () => ({build:{copyPublicDir:false}}),
    configResolved(config){root=config.publicDir;},
    writeBundle(options) {
      if(!options.dir) throw new Error('Missing island build directory');
      const output=resolve(options.dir);
      const copy=(path:string) => cpSync(resolve(root,path),resolve(output,path),{
        recursive:true,
        filter: path => path!==resolve(root,'assets/icons/faces'),
      });
      for(const path of ['icons','manifest.webmanifest','assets/brand','assets/icons','assets/atlas/index.json']) copy(path);
      const data = JSON.parse(readFileSync(resolve(root,'assets/atlas/index.json'),'utf8')) as {items:string[]};
      for (const page of data.items) {
        if(!/^items-\d+$/.test(page)) throw new Error('Unexpected items page '+page);
        copy('assets/atlas/'+page+'.json');
        copy('assets/atlas/'+page+'.webp');
      }
    }
  };
}

function hostedAssetWorker(): Plugin {
  let outDir = resolve(import.meta.dirname, 'dist');
  return {
    name: 'hosted-asset-worker',
    apply: (_config, env) => env.command === 'build' && env.mode !== 'three',
    enforce: 'post',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle(options, bundle) {
      if (process.env.VITE_REQUIRE_PLAYERS !== '1') return;
      const output = options.dir ? resolve(options.dir) : outDir;
      const template = readFileSync(resolve(import.meta.dirname, 'tools/release/asset-sw.js'), 'utf8');
      const manifest = immutableManifest(bundle, output, (name) => readFileSync(resolve(output, name)));
      writeFileSync(resolve(output, 'sw.js'), template.replace('__ASSET_MANIFEST__', JSON.stringify(manifest)));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [personalFile(), islandFiles(), hostedAssetWorker()],
  server: { port: 5173, strictPort: true, host: '127.0.0.1' },
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 4000,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/phaser') ? 'phaser' : undefined) } },
  },
  // 20 s a test: the long planner tests (old saves, train rides, stations) take 4 to 7 s on a busy Mac and the 5 s
  // default failed them by load alone (29 Nov 2026)
  test: { include: ['tests/**/*.test.ts'], environment: 'node', testTimeout: 20000 },
});
