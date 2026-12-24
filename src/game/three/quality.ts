// Local GPU budget. Only the currently visible world spends it. The
// story, input, actors, text, picking and save data never read these levels.
type SceneKind = 'other' | 'world' | 'arcade' | 'concert';
export class SceneQuality {
  scene: SceneKind = 'other';
  private tier = 0;
  private readonly samples: number;
  private smooth = true;
  get concertSamples() {
    return this.smooth ? this.samples : 0;
  }
  private readonly small: boolean;
  private readonly integrated: boolean;
  readonly fastLight = { value: false };
  constructor(small: boolean, integrated: boolean, samples = 0) {
    this.samples = integrated ? 0 : samples;
    this.small = small;
    this.integrated = integrated;
    this.tier = integrated ? 3 : 0;
    this.fastLight.value = integrated;
  }
  /** A desktop graphics processor has the room to look the grain of wood up again for each pixel. */
  get fine() {
    return !this.small && !this.integrated;
  }
  get level() {
    return this.tier;
  }
  get detailDistance() {
    if (this.integrated) return 8.25;
    if (this.tier === 0) return this.small ? 13.5 : 17;
    return this.tier === 1 ? 11.5 : this.tier === 2 ? 10.5 : 9.5;
  }
  get fewerShadows() {
    return this.tier >= 2;
  }
  /**
   * Return true if scenery absorbed this change. On recovery, restore the
   * scene pixels first. A bad stall needs the cheapest scenery immediately
   * and may lower resolution in the same sample to protect the 30 Hz floor.
   */
  adjust(direction: -1 | 1, fps: number, belowNative: boolean) {
    if (this.integrated || this.scene === 'other') return false;
    if (this.scene === 'concert') {
      if (!this.samples || (direction > 0 && belowNative) || this.smooth === direction > 0) return false;
      this.smooth = direction > 0;
      return direction > 0 || fps >= 33;
    }
    if (direction < 0) {
      if (this.tier === 3) return false;
      // Mini-games have a fixed small set. Their first useful trade is
      // a slower shadow refresh, then cheaper lighting for matte props.
      const step = this.scene === 'arcade' ? 2 : 1;
      this.tier = fps < 40 ? 3 : Math.min(3, Math.max(this.tier + 1, step, fps < 48 ? 2 : 1));
    } else {
      if (!this.tier || belowNative) return false;
      this.tier = this.scene === 'arcade' && this.tier === 2 ? 0 : this.tier - 1;
    }
    this.fastLight.value = this.tier >= 3;
    return direction > 0 || fps >= 33;
  }
}
