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

export function graphicsName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension?.('WEBGL_debug_renderer_info');
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
}
