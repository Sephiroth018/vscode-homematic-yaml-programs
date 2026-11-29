import { describe, expect, test, vi } from "vitest";
import { InventoryLoader } from "../../src/inventoryLoader";
import {
  DATAPOINT,
  DATAPOINT_ANSWER,
  DEVICE_ANSWER,
  DEVICE_ID_ANSWER,
  runnerAnswering,
  scriptRun,
  UNREACHABLE,
} from "../support/inventoryFakes";
import type { ScriptResult } from "@vscode-homematic-yaml-programs/core";
import type { InventoryState } from "../../src/inventoryLoader";

const LOADED = { kind: "loaded", devices: [{ id: 11, name: "Test switch", channels: [{ id: 12 }] }] };

/** Returns a script result that is answered once `answer` is called. */
function pendingAnswer(): { readonly result: Promise<ScriptResult>; readonly answer: (result: ScriptResult) => void } {
  const { promise, resolve } = Promise.withResolvers<ScriptResult>();
  return { result: promise, answer: resolve };
}

describe("InventoryLoader", () => {
  test("before a load there is no inventory", () => {
    expect(new InventoryLoader(vi.fn()).state).toStrictEqual({ kind: "none" });
  });

  test("a load reports loading and then the devices", async () => {
    const onStateChange = vi.fn<(state: InventoryState) => void>();
    const loader = new InventoryLoader(onStateChange);

    await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER));

    expect(onStateChange.mock.calls).toMatchObject([[{ kind: "loading" }], [LOADED]]);
    expect(loader.state).toMatchObject(LOADED);
  });

  test("a failed load keeps the failure", async () => {
    const loader = new InventoryLoader(vi.fn());

    const result = await loader.load(runnerAnswering(UNREACHABLE));

    expect([result, loader.state]).toStrictEqual([UNREACHABLE, { kind: "failed", failure: UNREACHABLE }]);
  });

  test("a load that finishes after a clear is discarded", async () => {
    const pending = pendingAnswer();
    const runner = runnerAnswering();
    runner.runScript.mockReturnValueOnce(pending.result);
    const loader = new InventoryLoader(vi.fn());
    const loading = loader.load(runner);

    loader.clear();
    pending.answer(scriptRun());

    expect([await loading, loader.state]).toStrictEqual([{ kind: "discarded" }, { kind: "none" }]);
  });

  test("a load that finishes after a newer one is discarded", async () => {
    const pending = pendingAnswer();
    const runner = runnerAnswering();
    runner.runScript.mockReturnValueOnce(pending.result);
    const loader = new InventoryLoader(vi.fn());
    const older = loader.load(runner);

    await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER));
    pending.answer(UNREACHABLE);

    expect(await older).toStrictEqual({ kind: "discarded" });
    expect(loader.state).toMatchObject(LOADED);
  });

  test("a channel's datapoints are fetched once and kept", async () => {
    const runner = runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, DATAPOINT_ANSWER);
    const loader = new InventoryLoader(vi.fn());
    await loader.load(runner);

    const results = [await loader.loadDatapoints(12), await loader.loadDatapoints(12)];

    expect(results).toStrictEqual([
      { kind: "fetched", objects: [DATAPOINT] },
      { kind: "fetched", objects: [DATAPOINT] },
    ]);
    expect(runner.runScript).toHaveBeenCalledTimes(3);
  });

  test("datapoints asked for again while being fetched are fetched once", async () => {
    const runner = runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, DATAPOINT_ANSWER);
    const loader = new InventoryLoader(vi.fn());
    await loader.load(runner);

    await Promise.all([loader.loadDatapoints(12), loader.loadDatapoints(12)]);

    expect(runner.runScript).toHaveBeenCalledTimes(3);
  });

  test("a failed datapoint fetch is returned and tried again next time", async () => {
    const loader = new InventoryLoader(vi.fn());
    await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, UNREACHABLE, DATAPOINT_ANSWER));

    const results = [await loader.loadDatapoints(12), await loader.loadDatapoints(12)];

    expect(results).toStrictEqual([UNREACHABLE, { kind: "fetched", objects: [DATAPOINT] }]);
  });

  test("a newer load fetches the datapoints anew", async () => {
    const runner = runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, DATAPOINT_ANSWER);
    const loader = new InventoryLoader(vi.fn());
    await loader.load(runner);
    await loader.loadDatapoints(12);
    await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, scriptRun()));

    expect(await loader.loadDatapoints(12)).toStrictEqual({ kind: "fetched", objects: [] });
  });

  test("datapoints without a load are discarded", async () => {
    expect(await new InventoryLoader(vi.fn()).loadDatapoints(12)).toStrictEqual({ kind: "discarded" });
  });

  test("datapoints fetched after a clear are discarded", async () => {
    const pending = pendingAnswer();
    const runner = runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER);
    const loader = new InventoryLoader(vi.fn());
    await loader.load(runner);
    runner.runScript.mockReturnValueOnce(pending.result);
    const fetching = loader.loadDatapoints(12);

    loader.clear();
    pending.answer(DATAPOINT_ANSWER);

    expect(await fetching).toStrictEqual({ kind: "discarded" });
  });
});
