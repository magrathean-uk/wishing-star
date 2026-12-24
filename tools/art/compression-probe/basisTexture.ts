// Experimental only: the game does not load this module, see the README beside it.
export const MAX_BASIS_INPUT = 8 * 1024 * 1024;
export const MAX_BASIS_SIDE = 2048;

const IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];

export interface BasisDimensions {
  width: number;
  height: number;
}

/** Reject textures outside the one-image, one-level subset supported by the pilot. */
export function basisDimensions(bytes: Uint8Array): BasisDimensions | null {
  if (bytes.byteLength < 80 || bytes.byteLength > MAX_BASIS_INPUT) return null;
  if (!IDENTIFIER.every((value, index) => bytes[index] === value)) return null;
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = header.getUint32(20, true);
  const height = header.getUint32(24, true);
  if (
    width < 1 ||
    height < 1 ||
    width > MAX_BASIS_SIDE ||
    height > MAX_BASIS_SIDE ||
    header.getUint32(28, true) !== 0 ||
    header.getUint32(32, true) !== 0 ||
    header.getUint32(36, true) !== 1 ||
    header.getUint32(40, true) !== 1
  )
    return null;
  return { width, height };
}

export function supportsS3tc(gl: { getExtension(name: string): unknown }): boolean {
  return !!(
    gl.getExtension('WEBGL_compressed_texture_s3tc') || gl.getExtension('WEBKIT_WEBGL_compressed_texture_s3tc')
  );
}

export type PilotTexture =
  | { kind: 'compressed'; width: number; height: number; alpha: boolean; blocks: Uint8Array }
  | { kind: 'png'; bitmap: ImageBitmap };

export interface PilotOptions {
  gl: { getExtension(name: string): unknown };
  ktxUrl: string;
  pngUrl: string;
  transcoderJsUrl: string;
  transcoderWasmUrl: string;
  alpha: boolean;
  timeoutMs?: number;
}

let inFlight = false;

function localUrl(path: string): string {
  const url = new URL(path, location.href);
  if (url.origin !== location.origin || !['http:', 'https:'].includes(url.protocol)) throw new Error('Non-local URL');
  return url.href;
}

async function boundedBytes(url: string, signal: AbortSignal): Promise<Uint8Array> {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error('Texture fetch failed');
  const declared = Number(response.headers.get('content-length'));
  if (declared > MAX_BASIS_INPUT) throw new Error('Texture too large');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > MAX_BASIS_INPUT) throw new Error('Texture too large');
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.length;
  }
  return joined;
}

function transcode(
  bytes: Uint8Array,
  dimensions: BasisDimensions,
  alpha: boolean,
  jsUrl: string,
  wasmUrl: string,
  timeoutMs: number,
): Promise<PilotTexture> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./basis.worker.ts', import.meta.url));
    const timer = setTimeout(() => finish(new Error('Texture worker timed out')), timeoutMs);
    function finish(error?: Error, texture?: PilotTexture): void {
      clearTimeout(timer);
      worker.terminate();
      if (error) reject(error);
      else if (texture) resolve(texture);
      else reject(new Error('Missing texture'));
    }
    worker.onerror = () => finish(new Error('Texture worker failed'));
    worker.onmessage = ({ data }) => {
      const expected = Math.ceil(dimensions.width / 4) * Math.ceil(dimensions.height / 4) * (alpha ? 16 : 8);
      if (
        !data ||
        data.width !== dimensions.width ||
        data.height !== dimensions.height ||
        data.alpha !== alpha ||
        !(data.blocks instanceof ArrayBuffer) ||
        data.blocks.byteLength !== expected
      )
        return finish(new Error('Invalid texture worker result'));
      finish(undefined, { kind: 'compressed', ...dimensions, alpha, blocks: new Uint8Array(data.blocks) });
    };
    worker.postMessage({ bytes: bytes.buffer, dimensions, alpha, jsUrl, wasmUrl }, [bytes.buffer]);
  });
}

/** A single bounded job, with PNG fallback for unavailable, invalid or unsupported compressed art. */
export async function loadBasisTexture(options: PilotOptions): Promise<PilotTexture> {
  const pngUrl = localUrl(options.pngUrl);
  const timeoutMs = Math.max(100, Math.min(30000, options.timeoutMs ?? 15000));
  try {
    if (inFlight || !supportsS3tc(options.gl)) throw new Error('Compression unavailable or busy');
    const jsUrl = localUrl(options.transcoderJsUrl);
    const wasmUrl = localUrl(options.transcoderWasmUrl);
    const ktxUrl = localUrl(options.ktxUrl);
    inFlight = true;
    try {
      const bytes = await boundedBytes(ktxUrl, AbortSignal.timeout(timeoutMs));
      const dimensions = basisDimensions(bytes);
      if (!dimensions) throw new Error('Invalid texture');
      return await transcode(bytes, dimensions, options.alpha, jsUrl, wasmUrl, timeoutMs);
    } finally {
      inFlight = false;
    }
  } catch {
    const response = await fetch(pngUrl, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error('Texture and PNG fallback failed');
    return { kind: 'png', bitmap: await createImageBitmap(await response.blob()) };
  }
}
