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

/** The UHD 620 can report eight CPU threads with no touchscreen. Use the
 * same rendering limits for both canvases when its name is available. */
export function constrainedRenderer(renderer: string): boolean {
  return /\bIntel(?:\s*\(R\))?\s+UHD Graphics 620\b/i.test(renderer);
}

export function graphicsName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension?.('WEBGL_debug_renderer_info');
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
}
