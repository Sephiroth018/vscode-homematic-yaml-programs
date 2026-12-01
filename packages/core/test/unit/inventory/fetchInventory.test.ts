import { describe, expect, test, vi } from "vitest";
import { CHANNELS_PER_SCRIPT, DEVICES_PER_SCRIPT, fetchDevices } from "../../../src/inventory/fetchInventory";
import { datapointsScript, deviceIdsScript, devicesScript } from "../../../src/inventory/inventoryScripts";
import { scriptOutput } from "../../support/scriptOutput";
import type { ScriptResult } from "../../../src/ccu/ccuSession";
import type { ScriptRunner } from "../../../src/inventory/fetchInventory";

const DEVICE_IDS = Array.from({ length: DEVICES_PER_SCRIPT + 1 }, (_, index) => index + 1);
const CHANNEL_IDS = Array.from({ length: CHANNELS_PER_SCRIPT + 1 }, (_, index) => index + 100);
const UNREACHABLE = { kind: "unreachable", message: "refused" } as const;

function scriptRun(...lines: readonly string[]): ScriptResult {
  return { kind: "scriptRun", output: scriptOutput(...lines) };
}

function deviceLine(id: number): string {
  return `device\t${id}\tName\tAddress\tCUxD\tType`;
}

function channelLine(id: number): string {
  return `channel\t${id}\tName\tAddress\tType`;
}

function datapointLine(channelId: number, id: number): string {
  return `${channelId}\t${id}\tSTATE\t2\t7\t0\t\tfalse\ttrue\t`;
}

/** Returns a mocked runner that answers with `answers` in turn. */
function runScriptAnswering(...answers: readonly ScriptResult[]) {
  return answers.reduce(
    (runScript, answer) => runScript.mockResolvedValueOnce(answer),
    vi.fn<ScriptRunner["runScript"]>(),
  );
}

describe("fetchDevices", () => {
  test("more devices than one script reads are read in chunks, one after another", async () => {
    const runScript = runScriptAnswering(
      scriptRun(...DEVICE_IDS.map(String)),
      scriptRun(deviceLine(1)),
      scriptRun(deviceLine(51)),
    );

    const result = await fetchDevices({ runScript });

    expect(runScript.mock.calls).toStrictEqual([
      [deviceIdsScript()],
      [devicesScript(DEVICE_IDS.slice(0, DEVICES_PER_SCRIPT))],
      [devicesScript(DEVICE_IDS.slice(DEVICES_PER_SCRIPT))],
    ]);
    expect(result).toMatchObject({ kind: "fetched", objects: [{ id: 1 }, { id: 51 }] });
  });

  test("the datapoints of more channels than one script reads are read in chunks, into their channels", async () => {
    const runScript = runScriptAnswering(
      scriptRun("1"),
      scriptRun(deviceLine(1), ...CHANNEL_IDS.map(channelLine)),
      scriptRun(datapointLine(100, 1000)),
      scriptRun(datapointLine(150, 1001)),
    );

    const result = await fetchDevices({ runScript });

    expect(runScript.mock.calls.slice(2)).toStrictEqual([
      [datapointsScript(CHANNEL_IDS.slice(0, CHANNELS_PER_SCRIPT))],
      [datapointsScript(CHANNEL_IDS.slice(CHANNELS_PER_SCRIPT))],
    ]);
    expect(result).toHaveProperty("objects.0.channels.0.datapoints.0.id", 1000);
    expect(result).toHaveProperty("objects.0.channels.1.datapoints", []);
    expect(result).toHaveProperty("objects.0.channels.50.datapoints.0.id", 1001);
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

  test("a failure to read the devices is returned and ends the reading", async () => {
    const runScript = runScriptAnswering(scriptRun(...DEVICE_IDS.map(String)), UNREACHABLE);

    const result = await fetchDevices({ runScript });

    expect([result, runScript.mock.calls.length]).toStrictEqual([UNREACHABLE, 2]);
  });

  test("a failure to read the datapoints is returned", async () => {
    const runScript = runScriptAnswering(scriptRun("1"), scriptRun(deviceLine(1), channelLine(100)), UNREACHABLE);

    expect(await fetchDevices({ runScript })).toStrictEqual(UNREACHABLE);
  });
});
