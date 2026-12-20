// Safari on an iPad may present a desktop user agent. Choose the render
// budget from the input and processor capabilities, including when a mouse
// or trackpad is attached. WebKit can report zero points and a coarse pointer.
export function compactGraphics(
  device: Pick<Navigator, 'maxTouchPoints' | 'hardwareConcurrency'> = navigator,
  coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
): boolean {
  return coarse || device.maxTouchPoints > 0 || device.hardwareConcurrency <= 4;
}
