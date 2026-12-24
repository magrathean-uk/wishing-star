// Safari on an iPad may present a desktop user agent. Choose the render
// budget from the input and processor capabilities, including when a mouse
// or trackpad is attached. WebKit can report zero points and a coarse pointer.
export function compactGraphics(
  device: Pick<Navigator, 'maxTouchPoints' | 'hardwareConcurrency'> = navigator,
  coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
  renderer = '',
): boolean {
  return coarse || device.maxTouchPoints > 0 || device.hardwareConcurrency <= 4 || constrainedRenderer(renderer);
}

// A CPU rasteriser can accept WebGL 2 yet take seconds per frame. Unknown
// names (including privacy-masked graphics cards) keep the usual 3D path.
export function softwareRenderer(renderer: string): boolean {
  return /\b(?:SwiftShader|llvmpipe|softpipe|Microsoft Basic Render Driver|Software Rasterizer)\b/i.test(renderer);
}

/** Even an eight-thread laptop may have a UHD 620. Use the same limits
 * on both canvases, including when 3D is requested on a CPU rasteriser. */
export function constrainedRenderer(renderer: string): boolean {
  return softwareRenderer(renderer) || /\bIntel(?:\s*\(R\))?\s+UHD Graphics 620\b/i.test(renderer);
}

/**
 * The widest world picture that is worth drawing, in pixels. The interface has its own canvas and is always sharp. A
 * Mac with Apple's own graphics nearly always has a screen of more than 3000 pixels, where 1920 look soft, and has the
 * power for more. It starts there, and the frame budget takes the extra pixels back first if they are too many.
 */
export function sceneLimit(small: boolean, gpu: string): number {
  if (small) return 1280;
  return /\bApple (?:M\d+|GPU)\b/.test(gpu) ? 2560 : FULL_WIDTH;
}
/** Safari calls every Mac an "Apple GPU", also those with Intel inside. Such a one has to earn the extra pixels. */
export function sceneStart(gpu: string): number {
  return /\bApple M\d/.test(gpu) ? Infinity : FULL_WIDTH;
}
/** Up to here pixels count as much as scenery. Anything above is a luxury. */
export const FULL_WIDTH = 1920;

export function graphicsName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension?.('WEBGL_debug_renderer_info');
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
}
