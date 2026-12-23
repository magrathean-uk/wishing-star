/** A decoded asset stays reserved until it is uploaded or disposed. */
export type AssetPriority = 'blocking' | 'visible' | 'prefetch';

export interface AssetRequest<T, R> {
  key: string;
  priority: AssetPriority;
  /** Upper bound for decoded bytes, including any allocation made before decode resolves. */
  reservedBytes: number;
  decode(signal: AbortSignal): Promise<T>;
  bytes(value: T): number;
  upload(value: T): R;
  dispose(value: T): void;
}

export interface AssetTicket<R> {
  promise: Promise<R>;
  cancel(): void;
}

interface Consumer<R> {
  priority: AssetPriority;
  resolve(value: R): void;
  reject(reason: Error): void;
}

interface Entry<T, R> {
  request: AssetRequest<T, R>;
  consumers: Set<Consumer<R>>;
  state: 'waiting' | 'decoding' | 'ready';
  controller: AbortController;
  value?: T;
  actualBytes: number;
  order: number;
}

const RANK: Record<AssetPriority, number> = { blocking: 0, visible: 1, prefetch: 2 };

/**
 * A queue for one decoded resource type. Call pump once per frame. Keyed requests share one decode and upload.
 * The first request owns the decode, upload and disposal functions; joined requests supply only their own priority.
 * A reservation must bound the real decode allocation. A decoder that returns more is rejected and disposed.
 * Upload takes ownership of a successful value. On failure it must leave ownership with the queue for disposal.
 */
export class AssetQueue<T, R> {
  private readonly entries = new Map<string, Entry<T, R>>();
  private sequence = 0;
  private active = 0;
  private reserved = 0;
  private readonly concurrency: number;
  private readonly byteBudget: number;
  private readonly uploadBudget: number;

  constructor(concurrency: number, byteBudget: number, uploadBudget: number) {
    if (![concurrency, byteBudget, uploadBudget].every((n) => Number.isSafeInteger(n) && n > 0)) {
      throw new Error('Queue limits must be positive safe integers');
    }
    this.concurrency = concurrency;
    this.byteBudget = byteBudget;
    this.uploadBudget = uploadBudget;
  }

  request(request: AssetRequest<T, R>): AssetTicket<R> {
    if (!request.key || !Number.isSafeInteger(request.reservedBytes) || request.reservedBytes <= 0) {
      throw new Error('A key and positive decoded-byte reservation are required');
    }
    if (request.reservedBytes > this.byteBudget) throw new Error('Asset exceeds the decoded-byte budget');
    let entry = this.entries.get(request.key);
    if (!entry) {
      entry = {
        request,
        consumers: new Set(),
        state: 'waiting',
        controller: new AbortController(),
        actualBytes: 0,
        order: this.sequence++,
      };
      this.entries.set(request.key, entry);
    }
    const owner = entry;
    let consumer!: Consumer<R>;
    const promise = new Promise<R>((resolve, reject) => {
      consumer = { priority: request.priority, resolve, reject };
      owner.consumers.add(consumer);
    });
    if (request.priority !== 'prefetch') this.makeRoomForRequired(owner);
    this.start();
    return {
      promise,
      cancel: () => {
        if (!owner.consumers.delete(consumer)) return;
        consumer.reject(new Error('Asset request cancelled'));
        if (!owner.consumers.size) this.abandon(owner);
        this.start();
      },
    };
  }

  /** Promote joined demand so speculative work is not held behind its old priority. */
  promote(key: string, priority: AssetPriority): void {
    const entry = this.entries.get(key);
    if (!entry) return;
    for (const consumer of entry.consumers) if (RANK[priority] < RANK[consumer.priority]) consumer.priority = priority;
    if (priority !== 'prefetch') this.makeRoomForRequired(entry);
    this.start();
  }

  /** One upload per call. A single oversized upload may proceed to prevent starvation. */
  pump(
    options: { allowPrefetch?: boolean; maxBytes?: number } = {},
  ): { key: string; bytes: number; oversized: boolean } | null {
    const entry = this.ordered('ready').find(
      (candidate) =>
        (options.allowPrefetch !== false || this.priority(candidate) !== RANK.prefetch) &&
        (options.maxBytes === undefined || candidate.actualBytes <= options.maxBytes),
    );
    if (!entry) return null;
    const value = entry.value!;
    const result = {
      key: entry.request.key,
      bytes: entry.actualBytes,
      oversized: entry.actualBytes > this.uploadBudget,
    };
    try {
      const uploaded = entry.request.upload(value);
      for (const consumer of entry.consumers) consumer.resolve(uploaded);
    } catch (error) {
      entry.request.dispose(value);
      const failure = this.error(error);
      for (const consumer of entry.consumers) consumer.reject(failure);
    } finally {
      entry.consumers.clear();
      this.release(entry);
      this.start();
    }
    return result;
  }

  /** Reservations include abandoned decodes until their promises settle. */
  stats(): { active: number; reservedBytes: number; queued: number; ready: number } {
    return {
      active: this.active,
      reservedBytes: this.reserved,
      queued: this.ordered('waiting').length,
      ready: this.ordered('ready').length,
    };
  }

  private priority(entry: Entry<T, R>): number {
    return Math.min(...[...entry.consumers].map((consumer) => RANK[consumer.priority]));
  }

  private ordered(state: Entry<T, R>['state']): Entry<T, R>[] {
    return [...this.entries.values()]
      .filter((entry) => entry.state === state && entry.consumers.size > 0)
      .sort((a, b) => this.priority(a) - this.priority(b) || a.order - b.order);
  }

  private makeRoomForRequired(required: Entry<T, R>): void {
    if (required.state !== 'waiting') return;
    // Cancel only enough speculative work to make room once its aborted decodes settle.
    let projectedActive = this.active;
    let projectedBytes = this.reserved;
    for (const entry of [...this.entries.values()]) {
      const bytesShort = projectedBytes + required.request.reservedBytes > this.byteBudget;
      if (projectedActive < this.concurrency && !bytesShort) break;
      if (this.priority(entry) !== RANK.prefetch || entry.state === 'waiting') continue;
      // A decoded page holds bytes but no slot: dropping it cannot help when only the slots are taken.
      if (!bytesShort && entry.state !== 'decoding') continue;
      if (entry.state === 'decoding') projectedActive--;
      projectedBytes -= entry.request.reservedBytes;
      for (const consumer of entry.consumers) consumer.reject(new Error('Prefetch superseded by required work'));
      entry.consumers.clear();
      this.abandon(entry);
    }
  }

  private start(): void {
    while (this.active < this.concurrency) {
      const entry = this.ordered('waiting')[0];
      if (!entry || this.reserved + entry.request.reservedBytes > this.byteBudget) return;
      entry.state = 'decoding';
      this.active++;
      this.reserved += entry.request.reservedBytes;
      void Promise.resolve()
        .then(() => entry.request.decode(entry.controller.signal))
        .then((value) => {
          let bytes: number;
          try {
            bytes = entry.request.bytes(value);
          } catch (error) {
            entry.request.dispose(value);
            throw error;
          }
          if (!entry.consumers.size || entry.controller.signal.aborted) {
            entry.request.dispose(value);
            this.release(entry);
          } else if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > entry.request.reservedBytes) {
            entry.request.dispose(value);
            throw new Error('Decoded asset exceeds its reservation');
          } else {
            entry.value = value;
            entry.actualBytes = bytes;
            entry.state = 'ready';
          }
        })
        .catch((error: unknown) => {
          const failure = this.error(error);
          for (const consumer of entry.consumers) consumer.reject(failure);
          entry.consumers.clear();
          this.release(entry);
        })
        .finally(() => {
          this.active--;
          this.start();
        });
    }
  }

  private abandon(entry: Entry<T, R>): void {
    entry.controller.abort();
    if (entry.state === 'ready') entry.request.dispose(entry.value!);
    if (entry.state !== 'decoding') this.release(entry);
    else if (this.entries.get(entry.request.key) === entry) this.entries.delete(entry.request.key);
  }

  private release(entry: Entry<T, R>): void {
    if (entry.state !== 'waiting') this.reserved -= entry.request.reservedBytes;
    if (this.entries.get(entry.request.key) === entry) this.entries.delete(entry.request.key);
  }

  private error(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error));
  }
}
