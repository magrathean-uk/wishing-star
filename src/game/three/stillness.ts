// Behind an open menu the world stands still, so it needs a new picture only now and then. The canvas keeps the last one.

/** The first pictures after the menu opens: the shadows and the soft edges settle on the last moment. */
const SETTLE = 3;
/** After that a change that a menu makes (a hat, a chair, an option) shows within a quarter of a second. */
const EVERY_MS = 250;

export class Stillness {
  private drawn = 0;
  private waited = 0;
  private asked = false;

  /** Draw in the next frame whatever happens: the picture was lost, or something in it changed. */
  ask = (): void => {
    this.asked = true;
  };
  /** Is a new picture due in this frame? In play it always is. */
  due(menuOpen: boolean, delta: number): boolean {
    if (!menuOpen) {
      this.drawn = this.waited = 0;
      this.asked = false;
      return true;
    }
    this.waited += delta;
    if (this.drawn >= SETTLE && !this.asked && this.waited < EVERY_MS) return false;
    this.drawn++;
    this.waited = 0;
    this.asked = false;
    return true;
  }
}
