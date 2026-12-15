/** A speculative portrait request. The asset loader joins it with demand for the same page. */
export interface PortraitPrefetchTicket {
  promise: Promise<void>;
  cancel(): void;
}

/**
 * One likely speaker at a time. The caller supplies an idle budget and an already resolved character art ID.
 * A completed or failed hint is not retried every frame; clearing or changing the candidate starts a new generation.
 */
export class PortraitPrefetch {
  private candidate = '';
  private ticket: PortraitPrefetchTicket | null = null;
  private generation = 0;
  private readonly request: (setId: string) => PortraitPrefetchTicket;

  constructor(request: (setId: string) => PortraitPrefetchTicket) {
    this.request = request;
  }

  hint(setId: string | null, idle: boolean): void {
    if (!idle || !setId) {
      this.cancel();
      return;
    }
    if (setId === this.candidate) return;
    this.cancel();
    this.candidate = setId;
    const generation = this.generation;
    const ticket = this.request(setId);
    this.ticket = ticket;
    void ticket.promise.then(
      () => {
        if (generation === this.generation && this.ticket === ticket) this.ticket = null;
      },
      () => {
        if (generation === this.generation && this.ticket === ticket) this.ticket = null;
      },
    );
  }

  cancel(): void {
    this.generation++;
    const ticket = this.ticket;
    this.ticket = null;
    this.candidate = '';
    ticket?.cancel();
  }
}
