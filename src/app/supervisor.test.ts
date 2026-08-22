import { describe, expect, it, vi } from "vitest";
import { WorkerSupervisor } from "./supervisor.js";

describe("WorkerSupervisor", () => {
  it("isolates processor failures and continues remaining work", async () => {
    const onError = vi.fn();
    const second = vi.fn().mockResolvedValue({ id: "work" });
    const supervisor = new WorkerSupervisor(
      [{ process_next: vi.fn().mockRejectedValue(new Error("failure")) }, { process_next: second }],
      { poll_ms: 100, on_error: onError },
    );

    await expect(supervisor.tick()).resolves.toBe(true);
    expect(onError).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it("waits only when idle and exits when aborted", async () => {
    const controller = new AbortController();
    const processor = vi.fn().mockResolvedValue(null);
    const delay = vi.fn().mockImplementation(async () => controller.abort());
    const supervisor = new WorkerSupervisor([{ process_next: processor }], { poll_ms: 250, delay });

    await supervisor.run(controller.signal);
    expect(processor).toHaveBeenCalledOnce();
    expect(delay).toHaveBeenCalledWith(250, controller.signal);
  });
});
