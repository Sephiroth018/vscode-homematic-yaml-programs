import { afterEach, describe, expect, test, vi } from "vitest";
import { SystemScheduler } from "../../src/systemScheduler";

describe("SystemScheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test("repeat calls the callback every interval until it's stopped", () => {
    vi.useFakeTimers();
    const callback = vi.fn();
    const stop = new SystemScheduler().repeat(callback, 1_000);

    vi.advanceTimersByTime(2_000);
    stop();
    vi.advanceTimersByTime(2_000);

    expect(callback).toHaveBeenCalledTimes(2);
  });
});
