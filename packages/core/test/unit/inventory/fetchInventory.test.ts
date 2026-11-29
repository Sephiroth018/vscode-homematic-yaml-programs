import { describe, expect, test, vi } from "vitest";
import { DEVICES_PER_SCRIPT, fetchDatapoints, fetchDevices } from "../../../src/inventory/fetchInventory";
import { datapointsScript, deviceIdsScript, devicesScript } from "../../../src/inventory/inventoryScripts";
import { scriptOutput } from "../../support/scriptOutput";
import type { ScriptResult } from "../../../src/ccu/ccuSession";
import type { ScriptRunner } from "../../../src/inventory/fetchInventory";

const IDS = Array.from({ length: DEVICES_PER_SCRIPT + 1 }, (_, index) => index + 1);
const UNREACHABLE = { kind: "unreachable", message: "refused" } as const;

function scriptRun(...lines: readonly string[]): ScriptResult {
  return { kind: "scriptRun", output: scriptOutput(...lines) };
}

function deviceLine(id: number): string {
  return `device\t${id}\tName\tAddress\tCUxD\tType`;
}

describe("fetchDevices", () => {
  test("more devices than one script reads are read in chunks, one after another", async () => {
    const runScript = vi
      .fn<ScriptRunner["runScript"]>()
      .mockResolvedValueOnce(scriptRun(...IDS.map(String)))
      .mockResolvedValueOnce(scriptRun(deviceLine(1)))
      .mockResolvedValueOnce(scriptRun(deviceLine(51)));

    const result = await fetchDevices({ runScript });

    expect(runScript.mock.calls).toStrictEqual([
      [deviceIdsScript()],
      [devicesScript(IDS.slice(0, DEVICES_PER_SCRIPT))],
      [devicesScript(IDS.slice(DEVICES_PER_SCRIPT))],
    ]);
    expect(result).toMatchObject({ kind: "fetched", objects: [{ id: 1 }, { id: 51 }] });
  });

  test("no devices run no script for them", async () => {
    const runScript = vi.fn<ScriptRunner["runScript"]>().mockResolvedValue(scriptRun());

    const result = await fetchDevices({ runScript });

    expect([result, runScript.mock.calls.length]).toStrictEqual([{ kind: "fetched", objects: [] }, 1]);
  });

  test("a failure to read the IDs is returned", async () => {
    const runScript = vi.fn<ScriptRunner["runScript"]>().mockResolvedValue(UNREACHABLE);

    expect(await fetchDevices({ runScript })).toStrictEqual(UNREACHABLE);
  });

  test("a failure midway is returned and ends the reading", async () => {
    const runScript = vi
      .fn<ScriptRunner["runScript"]>()
      .mockResolvedValueOnce(scriptRun(...IDS.map(String)))
      .mockResolvedValue(UNREACHABLE);

    const result = await fetchDevices({ runScript });

    expect([result, runScript.mock.calls.length]).toStrictEqual([UNREACHABLE, 2]);
  });
});

describe("fetchDatapoints", () => {
  test("one script reads the datapoints of the channels", async () => {
    const runScript = vi.fn<ScriptRunner["runScript"]>().mockResolvedValue(scriptRun("1\t10\tSTATE\t2\t7"));

    const result = await fetchDatapoints({ runScript }, [1]);

    expect(runScript.mock.calls).toStrictEqual([[datapointsScript([1])]]);
    expect(result).toMatchObject({ kind: "fetched", objects: new Map([[1, [{ id: 10 }]]]) });
  });

  test("a failure is returned", async () => {
    const runScript = vi.fn<ScriptRunner["runScript"]>().mockResolvedValue(UNREACHABLE);

    expect(await fetchDatapoints({ runScript }, [1])).toStrictEqual(UNREACHABLE);
  });
});
