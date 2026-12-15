// Isolated experimental KTX2 transcoder. The pinned Basis JavaScript and WASM are supplied by the probe.
interface BasisFile {
  isValid(): boolean;
  getWidth(): number;
  getHeight(): number;
  getHasAlpha(): boolean;
  getLevels(): number;
  getFaces(): number;
  getLayers(): number;
  startTranscoding(): boolean;
  getImageTranscodedSizeInBytes(level: number, layer: number, face: number, format: number): number;
  transcodeImageWithFlags(
    dst: Uint8Array,
    level: number,
    layer: number,
    face: number,
    format: number,
    flags: number,
    channel0: number,
    channel1: number,
  ): boolean;
  close(): void;
  delete(): void;
}
interface BasisModule {
  initializeBasis(): void;
  KTX2File: new (bytes: Uint8Array) => BasisFile;
}
declare const BASIS: (options: {
  instantiateWasm: (imports: WebAssembly.Imports, receive: (instance: WebAssembly.Instance) => void) => void;
}) => Promise<BasisModule>;
declare function importScripts(...urls: string[]): void;

// The pinned v2.1.0 WASM exports its own memory with a 2 GiB maximum. Tighten that maximum to 128 MiB
// before instantiation. Its SHA-256 and memory section are checked first; no other binary is modified.
async function boundedModule(url: string): Promise<WebAssembly.Module> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error('Missing transcoder');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > 2 * 1024 * 1024) throw new Error('Transcoder too large');
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const data = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  if (hash !== '411d4ae5f4e62d11c246f6fb4952bfee0696e5855047b111dbaf279867b8f815')
    throw new Error('Unexpected transcoder binary');
  const section = [1, 1, 0x8e, 2, 0x80, 0x80, 2];
  if (!section.every((value, index) => data[1492 + index] === value)) throw new Error('Unexpected memory layout');
  // Three-byte unsigned LEB128, 2048 pages of 64 KiB, keeping the module length unchanged.
  data.set([0x80, 0x90, 0x00], 1496);
  return WebAssembly.compile(data);
}

self.onmessage = async (event: MessageEvent) => {
  const { bytes, dimensions, alpha, jsUrl, wasmUrl } = event.data;
  let file: BasisFile | undefined;
  try {
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength > 8 * 1024 * 1024) throw new Error('Invalid input');
    importScripts(jsUrl);
    const wasm = await boundedModule(wasmUrl);
    const module = await BASIS({
      instantiateWasm(imports, receive) {
        receive(new WebAssembly.Instance(wasm, imports));
      },
    });
    module.initializeBasis();
    file = new module.KTX2File(new Uint8Array(bytes));
    if (
      !file.isValid() ||
      file.getWidth() !== dimensions.width ||
      file.getHeight() !== dimensions.height ||
      file.getWidth() > 2048 ||
      file.getHeight() > 2048 ||
      file.getHasAlpha() !== alpha ||
      file.getLevels() !== 1 ||
      file.getFaces() !== 1 ||
      file.getLayers() !== 0 ||
      !file.startTranscoding()
    )
      throw new Error('Unsupported texture');
    const format = alpha ? 3 : 2; // Basis cTFBC3 and cTFBC1.
    const size = file.getImageTranscodedSizeInBytes(0, 0, 0, format);
    const expected = Math.ceil(dimensions.width / 4) * Math.ceil(dimensions.height / 4) * (alpha ? 16 : 8);
    if (size !== expected || size > 4 * 1024 * 1024) throw new Error('Invalid output size');
    const blocks = new Uint8Array(size);
    if (!file.transcodeImageWithFlags(blocks, 0, 0, 0, format, 0, -1, -1)) throw new Error('Transcode failed');
    self.postMessage({ ...dimensions, alpha, blocks: blocks.buffer }, { transfer: [blocks.buffer] });
  } catch {
    self.postMessage({ error: true });
  } finally {
    file?.close();
    file?.delete();
  }
};
