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

const DEVICES = [{ id: 11, name: "Test switch", channels: [{ id: 12, datapoints: [DATAPOINT] }] }];

/** Returns a loader that has loaded {@link DEVICES}. */
async function aLoadedLoader(): Promise<InventoryLoader> {
  const loader = new InventoryLoader(vi.fn());
  await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, DATAPOINT_ANSWER));
  return loader;
}

describe("InventoryLoader", () => {
  test("before a load there is no inventory", () => {
    const loader = new InventoryLoader(vi.fn());

    expect([loader.state, loader.devices]).toStrictEqual([{ kind: "none" }, []]);
  });

  test("a load reports loading and then the devices", async () => {
    const onStateChange = vi.fn<(state: InventoryState) => void>();
    const loader = new InventoryLoader(onStateChange);

    await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, DATAPOINT_ANSWER));

    expect(onStateChange.mock.calls).toStrictEqual([[{ kind: "loading" }], [{ kind: "loaded" }]]);
    expect(loader.devices).toMatchObject(DEVICES);
  });

  test("a failed load keeps the failure", async () => {
    const loader = new InventoryLoader(vi.fn());

    const result = await loader.load(runnerAnswering(UNREACHABLE));

    expect([result, loader.state]).toStrictEqual([UNREACHABLE, { kind: "failed", failure: UNREACHABLE }]);
  });

  test("a newer load keeps the devices while it is under way", async () => {
    const loader = await aLoadedLoader();
    const runner = runnerAnswering();
    runner.runScript.mockReturnValueOnce(Promise.withResolvers<ScriptResult>().promise);

    void loader.load(runner);

    expect(loader.state).toStrictEqual({ kind: "loading" });
    expect(loader.devices).toMatchObject(DEVICES);
  });

  test("a newer load replaces the devices", async () => {
    const loader = await aLoadedLoader();

    await loader.load(runnerAnswering(scriptRun()));

    expect(loader.devices).toStrictEqual([]);
  });

  test("a newer load that fails keeps the devices", async () => {
    const loader = await aLoadedLoader();

    await loader.load(runnerAnswering(UNREACHABLE));

    expect(loader.devices).toMatchObject(DEVICES);
  });

  test("clearing drops the devices", async () => {
    const loader = await aLoadedLoader();

    loader.clear();

    expect([loader.state, loader.devices]).toStrictEqual([{ kind: "none" }, []]);
  });

  test("a load that finishes after a clear is discarded", async () => {
    const pending = Promise.withResolvers<ScriptResult>();
    const runner = runnerAnswering();
    runner.runScript.mockReturnValueOnce(pending.promise);
    const loader = new InventoryLoader(vi.fn());
    const loading = loader.load(runner);

    loader.clear();
    pending.resolve(scriptRun());

    expect([await loading, loader.state]).toStrictEqual([{ kind: "discarded" }, { kind: "none" }]);
  });

  test("a load that finishes after a newer one is discarded", async () => {
    const pending = Promise.withResolvers<ScriptResult>();
    const runner = runnerAnswering();
    runner.runScript.mockReturnValueOnce(pending.promise);
    const loader = new InventoryLoader(vi.fn());
    const older = loader.load(runner);

    await loader.load(runnerAnswering(DEVICE_ID_ANSWER, DEVICE_ANSWER, DATAPOINT_ANSWER));
    pending.resolve(UNREACHABLE);

    expect(await older).toStrictEqual({ kind: "discarded" });
    expect(loader.devices).toMatchObject(DEVICES);
  });
});
