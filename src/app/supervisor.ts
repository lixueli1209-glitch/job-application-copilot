export interface WorkProcessor {
  process_next(): Promise<unknown | null>;
}

export interface WorkerSupervisorOptions {
  poll_ms: number;
  on_error?: (error: unknown) => void;
  delay?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
}

function abortableDelay(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(done, milliseconds);
    function done(): void {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
}

export class WorkerSupervisor {
  readonly #delay: (milliseconds: number, signal: AbortSignal) => Promise<void>;

  constructor(
    private readonly processors: readonly WorkProcessor[],
    private readonly options: WorkerSupervisorOptions,
  ) {
    if (processors.length === 0) throw new Error("At least one work processor is required");
    this.#delay = options.delay ?? abortableDelay;
  }

  /** Executes at most one item per processor and reports whether any work was found. */
  async tick(): Promise<boolean> {
    let worked = false;
    for (const processor of this.processors) {
      try {
        if ((await processor.process_next()) !== null) worked = true;
      } catch (error) {
        this.options.on_error?.(error);
      }
    }
    return worked;
  }

  async run(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      const worked = await this.tick();
      if (!worked && !signal.aborted) await this.#delay(this.options.poll_ms, signal);
    }
  }
}
