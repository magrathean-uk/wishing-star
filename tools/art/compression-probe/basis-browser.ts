// Local, muted browser measurement for the experimental Basis worker.
// node tools/art/compression-probe/basis-browser.ts <sample-dir> <transcoder-dir> <report.json>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { stripTypeScriptTypes } from 'node:module';
import { chromium } from '@playwright/test';

const [sampleArg, transcoderArg, reportArg, sizeArg] = process.argv.slice(2);
const sampleSize = sizeArg ? Number(sizeArg) : 256;
if (!Number.isInteger(sampleSize) || sampleSize < 4 || sampleSize > 2048 || sampleSize % 4)
  throw new Error('Invalid sample size');
if (!sampleArg || !transcoderArg || !reportArg)
  throw new Error('Supply sample directory, transcoder directory and report path');
const samples = resolve(sampleArg);
const transcoder = resolve(transcoderArg);
const files = new Map<string, { body: Buffer | string; type: string }>();
function add(path: string, file: string, type: string): void {
  files.set(path, { body: readFileSync(file), type });
}
for (const name of ['ground', 'alpha']) {
  for (const codec of ['etc1s', 'uastc'])
    add(`/${name}-${codec}.ktx2`, resolve(samples, `${name}-${codec}.ktx2`), 'application/octet-stream');
  add(`/${name}.png`, resolve(samples, `${name}.png`), 'image/png');
}
add('/basis_transcoder.js', resolve(transcoder, 'basis_transcoder.js'), 'text/javascript');
add('/basis_transcoder.wasm', resolve(transcoder, 'basis_transcoder.wasm'), 'application/wasm');
for (const name of ['basisTexture', 'basis.worker']) {
  const source = readFileSync(resolve('src/game/experimental', name + '.ts'), 'utf8');
  const script = stripTypeScriptTypes(source, { mode: 'strip' });
  files.set('/' + name + '.js', {
    body: script.replace('./basis.worker.ts', './basis.worker.js'),
    type: 'text/javascript',
  });
}
files.set('/', { body: '<!doctype html><title>TEST: texture probe</title>', type: 'text/html' });

const server = createServer((req, res) => {
  const file = files.get(new URL(req.url ?? '/', 'http://localhost').pathname);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': file.type, 'cache-control': 'no-store' }).end(file.body);
});
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('No loopback listener');
const origin = `http://127.0.0.1:${address.port}`;
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const browser = await chromium.launch({
  ...(process.platform === 'win32' && existsSync(edge) ? { executablePath: edge } : { channel: 'chrome' }),
  headless: true,
  args: ['--mute-audio'],
});
try {
  const page = await browser.newPage();
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  await page.goto(origin);
  const result = await page.evaluate(async (sampleSize) => {
    const modulePath = '/basisTexture.js';
    const { loadBasisTexture } = await import(modulePath);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = sampleSize;
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) throw new Error('No WebGL');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const ext = gl.getExtension('WEBGL_compressed_texture_s3tc');
    if (!ext) throw new Error('No S3TC');
    const shader = (type: number, code: string) => {
      const value = gl.createShader(type)!;
      gl.shaderSource(value, code);
      gl.compileShader(value);
      if (!gl.getShaderParameter(value, gl.COMPILE_STATUS)) throw new Error(String(gl.getShaderInfoLog(value)));
      return value;
    };
    const program = gl.createProgram()!;
    gl.attachShader(
      program,
      shader(
        gl.VERTEX_SHADER,
        'attribute vec2 pos; varying vec2 uv; void main(){uv=(pos+1.0)/2.0;gl_Position=vec4(pos,0,1);}',
      ),
    );
    gl.attachShader(
      program,
      shader(
        gl.FRAGMENT_SHADER,
        'precision mediump float; varying vec2 uv; uniform sampler2D tex; void main(){gl_FragColor=texture2D(tex,uv);}',
      ),
    );
    gl.linkProgram(program);
    gl.useProgram(program);
    const points = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, points);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const attr = gl.getAttribLocation(program, 'pos');
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    const paint = (bitmap: ImageBitmap | null, blocks: Uint8Array | null, alpha: boolean) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      if (bitmap) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      else
        gl.compressedTexImage2D(
          gl.TEXTURE_2D,
          0,
          alpha ? ext.COMPRESSED_RGBA_S3TC_DXT5_EXT : ext.COMPRESSED_RGB_S3TC_DXT1_EXT,
          sampleSize,
          sampleSize,
          0,
          blocks!,
        );
      const error = gl.getError();
      if (error) throw new Error('WebGL upload ' + error);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const pixels = new Uint8Array(sampleSize * sampleSize * 4);
      gl.readPixels(0, 0, sampleSize, sampleSize, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.deleteTexture(tex);
      return pixels;
    };
    const results = [];
    for (const name of ['ground', 'alpha']) {
      const image = await createImageBitmap(await (await fetch('/' + name + '.png')).blob());
      const reference = paint(image, null, name === 'alpha');
      image.close();
      for (const codec of ['etc1s', 'uastc']) {
        const start = performance.now();
        const result = await loadBasisTexture({
          gl,
          ktxUrl: '/' + name + '-' + codec + '.ktx2',
          pngUrl: '/' + name + '.png',
          transcoderJsUrl: '/basis_transcoder.js',
          transcoderWasmUrl: '/basis_transcoder.wasm',
          alpha: name === 'alpha',
        });
        const elapsed = performance.now() - start;
        if (result.kind !== 'compressed') throw new Error('Unexpected PNG fallback for ' + name + ' ' + codec);
        const decoded = paint(null, result.blocks, name === 'alpha');
        let sum = 0,
          edge = 0,
          edgeCount = 0;
        for (let i = 0; i < decoded.length; i++) {
          const delta = decoded[i]! - reference[i]!;
          sum += delta * delta;
          const a = reference[(i & ~3) + 3]!;
          if (a > 0 && a < 255) {
            edge += delta * delta;
            edgeCount++;
          }
        }
        results.push({
          name,
          codec,
          rgbaRmse: Math.sqrt(sum / decoded.length),
          edgeRmse: edgeCount ? Math.sqrt(edge / edgeCount) : null,
          blockBytes: result.blocks.length,
          elapsedMs: elapsed,
        });
      }
    }
    const fallbackOptions = {
      gl,
      ktxUrl: '/ground-etc1s.ktx2',
      pngUrl: '/ground.png',
      transcoderJsUrl: '/basis_transcoder.js',
      transcoderWasmUrl: '/basis_transcoder.wasm',
      alpha: false,
    };
    const fallback = await loadBasisTexture({ ...fallbackOptions, gl: { getExtension: () => null } });
    if (fallback.kind !== 'png') throw new Error('Unsupported renderer did not fall back');
    const fallbackPixels = paint(fallback.bitmap, null, false);
    fallback.bitmap.close();
    const png = await createImageBitmap(await (await fetch('/ground.png')).blob());
    const originalPixels = paint(png, null, false);
    png.close();
    const fallbackMaxDelta = fallbackPixels.reduce(
      (max, value, index) => Math.max(max, Math.abs(value - originalPixels[index]!)),
      0,
    );
    if (fallbackMaxDelta) throw new Error('PNG fallback pixel mismatch');
    const missing = await loadBasisTexture({ ...fallbackOptions, ktxUrl: '/missing.ktx2' });
    if (missing.kind !== 'png') throw new Error('Missing compressed input did not fall back');
    missing.bitmap.close();
    return { renderer, results, unsupportedFallback: fallback.kind, missingFallback: missing.kind, fallbackMaxDelta };
  }, sampleSize);
  writeFileSync(resolve(reportArg), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
  await new Promise<void>((ok, fail) => server.close((error) => (error ? fail(error) : ok())));
}
