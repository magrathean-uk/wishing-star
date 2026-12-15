// Isolated Phaser KTX1 probe. Run from a fixture containing phaser.js, pw/, *.png and *.ktx.
// Usage: node texture-capabilities.ts <fixture-directory> [--edge]
import { createServer } from 'node:http';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? '.');
const edge = process.argv.includes('--edge');
const { chromium } = await import(pathToFileURL(join(dir, 'pw/index.mjs')).href);
const pageSource = `<!doctype html><title>TEST: compressed texture</title>
<div style="position:fixed;z-index:100;color:white;background:#333">Test run</div>
<script src="/phaser.js"></script><script>
window.probe = new Promise((resolve, reject) => {
  const errors = [];
  const loadStart = performance.now();
  const fileTimes = {};
  const uploadMs = {};
  const frameTimes = [];
  let previous = 0;
  class Scene extends Phaser.Scene {
    preload() {
      for (const method of ['addImage', 'addCompressedTexture']) {
        const original = this.textures[method];
        this.textures[method] = function(key, ...args) {
          const start = performance.now();
          try { return original.call(this, key, ...args); }
          finally { uploadMs[key] = performance.now() - start; }
        };
      }
      this.load.on('loaderror', f => errors.push(f.key));
      this.load.on('filecomplete', (key) => { fileTimes[key] = performance.now() - loadStart; });
      for (const name of ['0_0', 'objects-0']) {
        this.load.image(name + '-png', '/' + name + '.png');
        this.load.texture(name + '-ktx', {
          S3TC: { type: 'KTX', textureURL: '/' + name + '.ktx' },
          IMG: { textureURL: '/' + name + '.png' }
        });
        this.load.texture(name + '-fallback', { IMG: { textureURL: '/' + name + '.png' } });
      }
    }
    create() {
      const gl = this.game.renderer.gl;
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const report = {
        renderer: String(gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
        extensions: gl.getSupportedExtensions().filter(x => x.includes('compressed_texture')),
        errors, fileTimesMs: fileTimes, uploadMs, samples: {}
      };
      const capture = (key) => new Promise(done => {
        const image = this.add.image(0, 0, key).setOrigin(0);
        this.game.events.once('postrender', () => {
          const pixels = new Uint8Array(256 * 256 * 4);
          gl.readPixels(0, 0, 256, 256, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          image.destroy();
          done(pixels);
        });
      });
      (async () => {
        for (const name of ['0_0', 'objects-0']) {
          const plain = await capture(name + '-png');
          const compressed = await capture(name + '-ktx');
          const fallback = await capture(name + '-fallback');
          let diff = 0, fallbackDiff = 0, edgeDiff = 0, edgeCount = 0;
          for (let i = 0; i < plain.length; i += 4) {
            for (let c = 0; c < 4; c++) {
              diff += (plain[i+c] - compressed[i+c]) ** 2;
              fallbackDiff += (plain[i+c] - fallback[i+c]) ** 2;
            }
            if (plain[i+3] > 0 && plain[i+3] < 255) {
              edgeCount++;
              for (let c = 0; c < 4; c++) edgeDiff += (plain[i+c] - compressed[i+c]) ** 2;
            }
          }
          const source = this.textures.get(name + '-ktx').source[0];
          report.samples[name] = {
            chosen: source.compressionAlgorithm || 'IMG',
            rmse: Math.sqrt(diff / plain.length),
            edgeRmse: edgeCount ? Math.sqrt(edgeDiff / (edgeCount * 4)) : null,
            fallbackRmse: Math.sqrt(fallbackDiff / plain.length),
            width: source.width, height: source.height, glError: gl.getError()
          };
        }
        await new Promise(done => setTimeout(done, 2500));
        const sorted = [...frameTimes].sort((a, b) => a - b);
        report.frameTimes = {
          count: sorted.length,
          p50: sorted[Math.floor(sorted.length * 0.5)],
          p95: sorted[Math.floor(sorted.length * 0.95)],
          max: sorted[sorted.length - 1]
        };
        resolve(report);
      })().catch(reject);
    }
    update(time, delta) {
      if (previous && frameTimes.length < 200) frameTimes.push(delta);
      previous = time;
    }
  }
  new Phaser.Game({
    type: Phaser.WEBGL, width: 256, height: 256, transparent: true,
    render: { preserveDrawingBuffer: true, antialias: false }, scene: Scene,
    fps: { target: 60, smoothStep: false }
  });
});
</script>`;
const server = createServer((req, res) => {
  const name = new URL(req.url ?? '/', 'http://127.0.0.1').pathname.slice(1);
  if (!name) {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(pageSource);
    return;
  }
  if (!/^(phaser\.js|(?:0_0|objects-0)\.(?:png|ktx))$/.test(name)) {
    res.writeHead(404).end();
    return;
  }
  try {
    res.writeHead(200, { 'content-type': name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' });
    res.end(readFileSync(join(dir, name)));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('No loopback port');
const browser = await chromium.launch({
  ...(edge ? { channel: 'msedge' } : { channel: 'chrome' }),
  headless: true,
  args: ['--mute-audio', '--disable-background-networking'],
});
try {
  const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
  await page.route('**/*', (route: { request(): { url(): string }; continue(): void; abort(): void }) =>
    new URL(route.request().url()).origin === `http://127.0.0.1:${address.port}` ? route.continue() : route.abort(),
  );
  await page.goto(`http://127.0.0.1:${address.port}/`);
  const report = await page.evaluate(() => (window as unknown as { probe: Promise<unknown> }).probe);
  const payload = Object.fromEntries(
    ['0_0', 'objects-0'].map((name) => [
      name,
      {
        png: statSync(join(dir, name + '.png')).size,
        webp: statSync(join(dir, name + '.webp')).size,
        ktx: statSync(join(dir, name + '.ktx')).size,
      },
    ]),
  );
  const output = { browser: browser.version(), payload, ...(report as object) };
  writeFileSync(join(dir, 'result.json'), JSON.stringify(output, null, 2) + '\n');
  console.log(JSON.stringify(output));
} finally {
  await browser.close();
  server.close();
}
