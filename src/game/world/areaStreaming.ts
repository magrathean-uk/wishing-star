/** A prepared asset set stays alive until its replacement has been drawn. */
export interface PreparedArea {
  ready: Promise<boolean>;
  release(): void;
  canRelease?(): boolean;
  onRetire?(): void;
}

interface Pending {
  key: string;
  handle: PreparedArea;
  ready: boolean | null;
}

/** Keep an unfinished destination alive during the bounded fallback window. */
export function fallbackMayRelease(result: boolean | null, legacyReady: boolean, fallbackMs: number): boolean {
  return result !== true && ((result === false && legacyReady) || fallbackMs >= 4000);
}

/** Owns speculative and active area sets across asynchronous transitions. */
export class AreaStreaming {
  private active: Pending | null = null;
  private pending: Pending | null = null;
  private retired: PreparedArea[] = [];
  private disposed = false;

  get pendingKey(): string | null {
    return this.pending?.key ?? null;
  }

  get activeKey(): string | null {
    return this.active?.key ?? null;
  }

  prepare(key: string, make: () => PreparedArea, promote = false): void {
    if (this.disposed || (!promote && (this.active?.key === key || this.pending?.key === key))) return;
    const handle = make();
    const next: Pending = { key, handle, ready: null };
    const old = this.pending;
    this.pending = next;
    if (old) this.retire(old.handle);
    void handle.ready.then(
      (ready) => {
        if (!this.disposed && this.pending === next) next.ready = ready;
      },
      () => {
        if (!this.disposed && this.pending === next) next.ready = false;
      },
    );
  }

  /** True when the requested set may be adopted. A false result remains retryable. */
  adopt(key: string): boolean {
    const candidate = this.pending;
    if (!candidate || candidate.key !== key || candidate.ready !== true) return false;
    if (this.active) {
      this.active.handle.onRetire?.();
      this.retired.push(this.active.handle);
    }
    this.active = candidate;
    this.pending = null;
    return true;
  }

  result(key: string): boolean | null {
    return this.pending?.key === key ? this.pending.ready : null;
  }

  cancelPending(): void {
    if (this.pending) this.retire(this.pending.handle);
    this.pending = null;
  }

  /** Call after the new area has been rendered and pinned its visible ground chunks. */
  rendered(): void {
    this.retired = this.retired.filter((handle) => {
      if (handle.canRelease && !handle.canRelease()) return true;
      handle.release();
      return false;
    });
  }

  private retire(handle: PreparedArea): void {
    handle.onRetire?.();
    if (handle.canRelease && !handle.canRelease()) this.retired.push(handle);
    else handle.release();
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelPending();
    this.active?.handle.release();
    this.active = null;
    for (const handle of this.retired) handle.release();
    this.retired = [];
  }
}
