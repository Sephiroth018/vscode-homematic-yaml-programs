import { datapointsScript, deviceIdsScript, devicesScript } from "./inventoryScripts";
import { parseDatapoints, parseDeviceIds, parseDevices } from "./regaInventoryWire";
import type { ScriptResult } from "../ccu/ccuSession";
import type { Datapoint, Device, InventoryResult } from "./inventory";

/** How many devices one script reads; ReGa runs nothing else while a script runs. */
export const DEVICES_PER_SCRIPT = 50;

/** Runs HM Scripts on a CCU. */
export interface ScriptRunner {
  runScript(script: string): Promise<ScriptResult>;
}

/** Reads every device with its channels, {@link DEVICES_PER_SCRIPT} devices at a time. */
export async function fetchDevices(runner: ScriptRunner): Promise<InventoryResult<readonly Device[]>> {
  const fetchedIds = await readWithScript(runner, deviceIdsScript(), parseDeviceIds);
  if (fetchedIds.kind !== "fetched") {
    return fetchedIds;
  }
  const devices: Device[] = [];
  for (let start = 0; start < fetchedIds.objects.length; start += DEVICES_PER_SCRIPT) {
    const chunk = fetchedIds.objects.slice(start, start + DEVICES_PER_SCRIPT);
    const result = await readWithScript(runner, devicesScript(chunk), parseDevices);
    if (result.kind !== "fetched") {
      return result;
    }
    devices.push(...result.objects);
  }
  return { kind: "fetched", objects: devices };
}

/** Reads the datapoints of the channels, by channel ID. */
export async function fetchDatapoints(
  runner: ScriptRunner,
  channelIds: readonly number[],
): Promise<InventoryResult<ReadonlyMap<number, readonly Datapoint[]>>> {
  return readWithScript(runner, datapointsScript(channelIds), (output) => parseDatapoints(output, channelIds));
}

async function readWithScript<T>(
  runner: ScriptRunner,
  script: string,
  parse: (output: string) => InventoryResult<T>,
): Promise<InventoryResult<T>> {
  const result = await runner.runScript(script);
  return result.kind === "scriptRun" ? parse(result.output) : result;
}
