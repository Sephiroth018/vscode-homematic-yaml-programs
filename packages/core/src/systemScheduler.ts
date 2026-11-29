/** Calls a function repeatedly, standing in for the clock. */
export interface Scheduler {
  /** Calls `callback` every `intervalMs` until the returned function is called. */
  repeat(callback: () => void, intervalMs: number): () => void;
}

/** Schedules with the system clock. */
export class SystemScheduler implements Scheduler {
  repeat(callback: () => void, intervalMs: number): () => void {
    const timer = setInterval(callback, intervalMs);
    return () => {
      clearInterval(timer);
    };
  }
}
