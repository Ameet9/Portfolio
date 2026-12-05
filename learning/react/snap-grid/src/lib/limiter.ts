/**
 * Caps how many images download at once. When many cards enter the viewport together (fast scroll,
 * tall screens) their requests would otherwise all fire at the same moment and compete for bandwidth.
 */
export interface Slot {
  /** Resolves when a download slot is granted. Never resolves if released first. */
  ready: Promise<void>;
  /** Idempotent. Frees the slot, or leaves the queue if not granted yet. */
  release(): void;
}

export class Limiter {
  private active = 0;
  private waiting: Array<() => void> = [];

  constructor(private readonly max: number) {
    if (!Number.isInteger(max) || max < 1) throw new Error('max must be a positive integer');
  }

  get activeCount(): number {
    return this.active;
  }

  get queuedCount(): number {
    return this.waiting.length;
  }

  acquire(): Slot {
    let granted = false;
    let released = false;
    let grant!: () => void;
    const ready = new Promise<void>((resolve) => {
      grant = () => {
        granted = true;
        this.active++;
        resolve();
      };
    });
    if (this.active < this.max) grant();
    else this.waiting.push(grant);

    return {
      ready,
      release: () => {
        if (released) return;
        released = true;
        if (granted) {
          this.active--;
          this.drain();
        } else {
          const i = this.waiting.indexOf(grant);
          if (i !== -1) this.waiting.splice(i, 1);
        }
      },
    };
  }

  private drain(): void {
    while (this.active < this.max && this.waiting.length > 0) this.waiting.shift()!();
  }
}
